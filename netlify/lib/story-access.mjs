import { project, publishableKey } from './book-cloud.js';

export const storyCookie = '__Host-sf-story';
export const storySessionPath = '/data/_story-access';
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

export async function verifyStoryToken(token, { fetcher = fetch, allowedEmails = env('STORY_ACCESS_ALLOWED_EMAILS') || '' } = {}) {
  if (!token || token.length > 3800 || !tokenPattern.test(token)) return 401;
  try {
    const response = await fetcher(project+'/auth/v1/user', {
      headers: { apikey:publishableKey, Authorization:'Bearer '+token },
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      await response.body?.cancel();
      return response.status === 400 || response.status === 401 || response.status === 403 ? 401 : 503;
    }
    const user = await response.json();
    if (!user?.id || user.is_anonymous === true) return 401;
    if (user.app_metadata?.site_admin === true) return 204;
    const emails = new Set(allowedEmails.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));
    return user.email_confirmed_at && emails.has(String(user.email || '').trim().toLowerCase()) ? 204 : 403;
  } catch { return 503; }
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
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') || '')?.[1];
  const status = await verify(token);
  headers.set('Set-Cookie',status === 204 ? cookie(token,3600) : cookie('',0));
  return new Response(null,{status,headers});
}
