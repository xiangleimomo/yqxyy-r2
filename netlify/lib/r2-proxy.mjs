import { getObject } from './r2.mjs';
import { checkStoryRequest, denied, internalStoryBackup, privateHeaders, storyKey, storyAdmin, storyAdminPath, storySession, storySessionPath } from './story-access.mjs';

export async function serveData(request, fetchObject = getObject, checkAccess = checkStoryRequest) {
  const path = new URL(request.url).pathname;
  if (path === storySessionPath) return storySession(request);
  if (path === storyAdminPath) return storyAdmin(request);
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Netlify-CDN-Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  if (!['GET', 'HEAD'].includes(request.method)) {
    headers.set('Allow', 'GET, HEAD');
    return new Response(null, { status: 405, headers });
  }
  let key;
  try { key = decodeURIComponent(new URL(request.url).pathname.slice(1)); }
  catch { return new Response(null, { status: 400, headers }); }
  if (!key.startsWith('data/') || key.endsWith('/') || key.split('/').some(p => !p || p === '.' || p === '..' || p.includes('\\')) || /[\x00-\x1f]/.test(key)) return new Response(null, { status: 400, headers });
  try {
    if (storyKey(key)) {
      const status = await checkAccess(request);
      if (status !== 204) return denied(status);
      // Operational backups are not a browser-facing course source.
      if (internalStoryBackup(key)) return denied(404);
      for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
    }
    const forwarded = new Headers();
    for (const name of ['range', 'if-range', 'if-none-match', 'if-modified-since']) if (request.headers.has(name)) forwarded.set(name, request.headers.get(name));
    const upstream = await fetchObject(key, { method: request.method, headers: forwarded, signal: AbortSignal.timeout(20000) });
    if (![200, 206, 304, 404, 416].includes(upstream.status)) {
      await upstream.body?.cancel();
      return new Response(request.method === 'HEAD' ? null : 'Resource temporarily unavailable', { status: 502, headers });
    }
    for (const name of ['content-type', 'content-range', 'accept-ranges', 'etag', 'last-modified']) if (upstream.headers.has(name)) headers.set(name, upstream.headers.get(name));
    // Fetch may decompress upstream bodies; do not forward compressed Content-Length.
    if (!upstream.headers.has('content-encoding') && upstream.headers.has('content-length')) headers.set('content-length', upstream.headers.get('content-length'));
    if (key.endsWith('.m3u8')) headers.set('content-type', 'application/vnd.apple.mpegurl');
    if (key.endsWith('.vtt')) headers.set('content-type', 'text/vtt; charset=utf-8');
    if (request.method === 'HEAD' || upstream.status === 304) {
      await upstream.body?.cancel();
      return new Response(null, { status: upstream.status, headers });
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return new Response(request.method === 'HEAD' ? null : 'Resource temporarily unavailable', { status: 503, headers });
  }
}

// Local preview only: use the documented public R2 origin for the narrowly
// scoped public catalog/lesson files. No credentials, private inbox or writes.
const publicPreviewKey=key=>/^(?:data\/(?:movie-series|movie-playback|movie-hub-catalog|movie-hub-providers|movie-posters)\.json|data\/movies\/[a-zA-Z0-9_-]+\/movies\.json|data\/movie-library\/v2\/(?:index\.json|objects\/[a-f0-9]{64}\.json)|data\/video-study\/(?:catalog-v2\.json|published\/vs-[a-z0-9_-]+\/[a-f0-9]{20}\/(?:course|en|zh)\.json|movie-tracks\/[A-Za-z0-9_-]+\/bundle\.json))$/.test(key);
export function localPublicPreview(request,enabled){
  return enabled==="1"&&["localhost","127.0.0.1","[::1]"].includes(new URL(request.url).hostname);
}
export default request => {
  const enabled=globalThis.Netlify?.env?.get("YQX_LOCAL_PUBLIC_READ")??globalThis.process?.env?.YQX_LOCAL_PUBLIC_READ;
  if(!localPublicPreview(request,enabled))return serveData(request);
  return serveData(request,(key,options)=>{
    if(!publicPreviewKey(key))return getObject(key,options);
    const url=new URL("/"+key.split("/").map(encodeURIComponent).join("/"),"https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev");
    return fetch(url,{...options,redirect:"error",cache:"no-store"});
  });
};
export const config = { path: '/data/*' };
