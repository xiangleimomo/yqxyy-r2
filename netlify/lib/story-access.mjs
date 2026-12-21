import { project, publishableKey } from './book-cloud.js';

export const storyCookie = '__Host-sf-story';
export const storySessionPath = '/data/_story-access';
export const storyAdminPath = '/data/_story-access-admin';
const jsonKeys = new Set(['data/series-list.json', 'data/search-index.json', 'data/littlefox-episode-pdfs.json']);
export const storyKey = key => jsonKeys.has(key) ||
  /^data\/(?:little-fox-[^/]+|journey-to-the-west|three-kingdoms|__littlefox[-_][^/]+|__course-backups)\//.test(key);
export const internalStoryBackup = key => /^data\/(?:__littlefox[-_][^/]+|__course-backups)\//.test(key);
export const storyBookId = id => /^littlefox-c\d{7}$/.test(id);
export const privateHeaders = { 'Cache-Control': 'private, no-store', 'Netlify-CDN-Cache-Control': 'no-store', 'Vary': 'Cookie' };
export const denied = status => new Response(null, { status, headers: privateHeaders });
const env = name => globalThis.Netlify?.env?.get(name) ?? globalThis.process?.env?.[name];
const tokenPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const cookieToken = request => (request.headers.get('cookie') || '').split(';').map(x=>x.trim())
  .find(x => x.startsWith(storyCookie + '='))?.slice(storyCookie.length+1);
const cookie = (value, age) => storyCookie+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';

const legacyEmails = value => new Set(value.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));
const bearer = request => /^Bearer (\S+)$/.exec(request.headers.get('authorization') || '')?.[1];
const validToken = token => !!token && token.length <= 3800 && tokenPattern.test(token);

async function authUser(token, fetcher) {
  if (!validToken(token)) return {status:401};
  try {
    const response = await fetcher(project+'/auth/v1/user', {
      headers: { apikey:publishableKey, Authorization:'Bearer '+token },
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      await response.body?.cancel();
      return {status:[400,401,403].includes(response.status) ? 401 : 503};
    }
    const user = await response.json();
    return user?.id && user.is_anonymous !== true ? {user} : {status:401};
  } catch { return {status:503}; }
}

function rpc(name, token, args, fetcher) {
  return fetcher(project+'/rest/v1/rpc/'+name, {
    method:'POST', headers:{apikey:publishableKey, Authorization:'Bearer '+token, 'Content-Type':'application/json'},
    body:JSON.stringify(args), cache:'no-store', redirect:'error', signal:AbortSignal.timeout(5000)
  });
}

export async function verifyStoryToken(token, { fetcher = fetch, allowedEmails = env('STORY_ACCESS_ALLOWED_EMAILS') || '' } = {}) {
  const {user,status} = await authUser(token, fetcher);
  if (!user) return status;
  if (user.app_metadata?.site_admin === true) return 204;
  if (!user.email_confirmed_at || !user.email) return 403;
  try {
    const response = await rpc('story_access_decision', token, {}, fetcher);
    if (!response.ok) { await response.body?.cancel(); return 503; }
    const decision = await response.json();
    if (decision === true) return 204;
    if (decision === false) return 403;
    if (decision !== null) return 503;
    return legacyEmails(allowedEmails).has(user.email.trim().toLowerCase()) ? 204 : 403;
  } catch { return 503; }
}

export async function storyAdmin(request, {fetcher=fetch, allowedEmails=env('STORY_ACCESS_ALLOWED_EMAILS') || ''}={}) {
  if (request.method !== 'POST') return denied(405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return denied(403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return denied(415);
  const token = bearer(request);
  const {user,status} = await authUser(token, fetcher);
  if (!user) return denied(status);
  if (user.app_metadata?.site_admin !== true) return denied(403);
  let action, email;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return denied(413);
    ({action,email} = JSON.parse(raw));
  } catch { return denied(400); }
  if (!['list','grant','revoke'].includes(action)) return denied(400);
  if (action !== 'list' && (typeof email !== 'string' || email.length > 254 ||
      !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email.trim()))) return denied(400);
  try {
    const response = await rpc('story_access_manage', token, {p_action:action,p_email:action === 'list' ? null : email.trim().toLowerCase()}, fetcher);
    if (!response.ok) {
      const detail = await response.json().catch(()=>null);
      return denied(detail?.code === 'P0002' ? 422 : detail?.code === '42501' ? 403 : detail?.code === '22023' ? 400 : 503);
    }
    const result = await response.json();
    if (action !== 'list' && (!result || result.enabled !== (action === 'grant'))) return denied(503);
    if (action !== 'list') return Response.json(result,{headers:privateHeaders});
    if (!Array.isArray(result)) return denied(503);
    const combined = new Map([...legacyEmails(allowedEmails)].map(email=>[email,{email,enabled:true,source:'legacy'}]));
    for (const row of result) combined.set(row.email,{...row,source:'dynamic'});
    return Response.json([...combined.values()].sort((a,b)=>a.email.localeCompare(b.email)),{headers:privateHeaders});
  } catch { return denied(503); }
}

export function checkStoryRequest(request, verify = verifyStoryToken) {
  return verify(cookieToken(request));
}

export async function storySession(request, verify = verifyStoryToken) {
  if (!['POST','DELETE'].includes(request.method)) return denied(405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return denied(403);
  const headers = new Headers(privateHeaders);
  if (request.method === 'DELETE') {
    headers.set('Set-Cookie',cookie('',0));
    return new Response(null,{status:204,headers});
  }
  const token = bearer(request);
  const status = await verify(token);
  headers.set('Set-Cookie',status === 204 ? cookie(token,3600) : cookie('',0));
  return new Response(null,{status,headers});
}
