// Authorization resolver only: never fetches/relays media or extracts iframe tokens.
class ResolverError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
const fail = (code, status) => { throw new ResolverError(code, status); };
const split = value => String(value || '').split(',').map(x => x.trim()).filter(Boolean);
export function safeUrl(value, hosts) {
  let url; try { url = new URL(value); } catch { fail('INVALID_URL'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
      !hosts.includes(url.hostname) || url.hostname === 'localhost' || !url.hostname.includes('.') ||
      /(^|\.)(localhost|local|internal|test|invalid)$/.test(url.hostname) ||
      /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')) fail('HOST_NOT_ALLOWED');
  return url;
}
export function parameters(url) {
  const p = url.searchParams;
  for (const key of p.keys()) if (!['provider','tmdb','media_type','season','episode'].includes(key) || p.getAll(key).length !== 1) fail('INVALID_PARAMETERS');
  const integer = (v, max) => /^[1-9]\d{0,8}$/.test(v || '') && Number(v) <= max;
  const provider = p.get('provider');
  if (!/^(direct-rule|managed-[1-9]\d{0,9}|[a-z][a-z0-9-]{0,63})$/.test(provider || '')) fail('INVALID_PROVIDER');
  if (provider.startsWith('managed-') && !/^managed-[1-9]\d{0,9}$/.test(provider)) fail('INVALID_PROVIDER');
  if (!integer(p.get('tmdb'), 999999999)) fail('INVALID_TMDB');
  const type = p.get('media_type') || 'movie';
  if (!['movie','tv'].includes(type)) fail('INVALID_MEDIA_TYPE');
  if (type === 'tv' && (!integer(p.get('season'), 9999) || !integer(p.get('episode'), 99999))) fail('INVALID_EPISODE');
  if (type === 'movie' && (p.has('season') || p.has('episode'))) fail('INVALID_EPISODE');
  return {provider, tmdb:p.get('tmdb'), media_type:type, season:p.get('season'), episode:p.get('episode')};
}
function expand(template, p) {
  const result = String(template || '').replaceAll('{tmdbId}', p.tmdb).replaceAll('{seasonNumber}', p.season || '').replaceAll('{episodeNumber}', p.episode || '');
  if (/[{}]/.test(result)) fail('INVALID_TEMPLATE');
  return result;
}
async function json(fetcher, url, headers = {}) {
  const response = await fetcher(url, {headers, redirect:'manual', signal:AbortSignal.timeout(8000)});
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) fail('UPSTREAM_UNAVAILABLE', 502);
  // Bound streamed bodies too; Content-Length alone is not reliable.
  const reader = response.body?.getReader(); if (!reader) fail('UPSTREAM_UNAVAILABLE', 502);
  let size = 0; const chunks = [];
  while (true) {
    const {done,value} = await reader.read(); if (done) break;
    size += value.length; if (size > 262144) { await reader.cancel(); fail('UPSTREAM_TOO_LARGE', 502); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { fail('INVALID_UPSTREAM_RESPONSE', 502); }
}
function settings(env) {
  let providers; try { providers = JSON.parse(env.AUTHORIZED_PROVIDERS || '{}'); } catch { fail('CONFIGURATION_ERROR', 503); }
  if (!providers || Array.isArray(providers) || typeof providers !== 'object') fail('CONFIGURATION_ERROR', 503);
  return providers;
}
async function database(env, fetcher, path) {
  const base = safeUrl(env.SUPABASE_URL, ['aswyecjfjayvrlijmwzl.supabase.co']);
  if (!env.SUPABASE_PUBLISHABLE_KEY) fail('CONFIGURATION_ERROR', 503);
  return json(fetcher, new URL('/rest/v1/' + path, base), {apikey:env.SUPABASE_PUBLISHABLE_KEY});
}
async function authorize(request, env, fetcher) {
  const authorization = request.headers.get('Authorization') || '';
  if (!/^Bearer [A-Za-z0-9_.-]{20,4096}$/.test(authorization)) fail('AUTH_REQUIRED', 401);
  const base = safeUrl(env.SUPABASE_URL, ['aswyecjfjayvrlijmwzl.supabase.co']);
  let user;
  try { user = await json(fetcher, new URL('/auth/v1/user', base), {apikey:env.SUPABASE_PUBLISHABLE_KEY, Authorization:authorization}); }
  catch { fail('AUTH_INVALID', 401); }
  if (!user?.id) fail('AUTH_INVALID', 401);
  return user.id;
}
export async function resolve(p, env, fetcher = fetch) {
  const config = settings(env)[p.provider];
  if (p.provider.startsWith('managed-')) {
    const rows = await database(env, fetcher, `movie_source_providers?select=id,name,movie_url,tv_url,enabled&id=eq.${p.provider.slice(8)}&enabled=eq.true&limit=1`);
    const row = rows?.[0]; if (!row) fail('PROVIDER_UNAVAILABLE', 404);
    const url = safeUrl(expand(p.media_type === 'tv' ? row.tv_url : row.movie_url, p), split(env.ALLOWED_EMBED_HOSTS));
    return {success:true, provider:p.provider, type:'embed', url:url.href, expires_at:null,
      native_playable:false, headers_required:false, reason:'EMBED_ONLY', refreshable:false};
  }
  if (!config?.enabled || config.authorization_confirmed !== true) fail('PROVIDER_AUTHORIZATION_REQUIRED', 403);
  if (config.drm || config.session_bound || config.ip_bound) fail('NATIVE_PLAYBACK_NOT_SUPPORTED', 422);
  let data;
  if (p.provider === 'direct-rule' && config.kind === 'template') {
    const rows = await database(env, fetcher, 'movie_direct_rule?select=movie_url,tv_url,enabled&id=eq.1&enabled=eq.true&limit=1');
    if (!rows?.[0]) fail('PROVIDER_UNAVAILABLE', 404);
    data = {type:'hls',url:expand(p.media_type === 'tv' ? rows[0].tv_url : rows[0].movie_url, p)};
  } else if (config.kind === 'authorized-json') {
    const endpoint = safeUrl(expand(p.media_type === 'tv' ? config.tv_endpoint : config.movie_endpoint, p), config.api_hosts || []);
    // These are documented service credentials, never a copied viewer cookie or browser identity.
    const headers = {Accept:'application/json'};
    if (config.credential_binding) {
      if (!env[config.credential_binding]) fail('PROVIDER_CREDENTIAL_MISSING', 503);
      if (!['Authorization','X-Api-Key'].includes(config.credential_header || 'Authorization')) fail('CONFIGURATION_ERROR', 503);
      const name = config.credential_header || 'Authorization';
      headers[name] = (name === 'Authorization' ? 'Bearer ' : '') + env[config.credential_binding];
    }
    data = await json(fetcher, endpoint, headers);
  } else fail('PROVIDER_UNSUPPORTED', 422);
  if (data.drm || data.session_bound || data.ip_bound) fail('NATIVE_PLAYBACK_NOT_SUPPORTED', 422);
  if (!['hls','mp4'].includes(data.type)) fail('UNSUPPORTED_MEDIA', 422);
  if (data.headers_required || Object.keys(data.headers || {}).length) fail('PLAYBACK_HEADERS_UNSUPPORTED', 422);
  const url = safeUrl(data.url, config.media_hosts || []);
  let expires_at = null;
  if (data.expires_at != null) {
    const expiration = typeof data.expires_at === 'string' ? Date.parse(data.expires_at) : NaN;
    if (!Number.isFinite(expiration)) fail('INVALID_EXPIRY', 502);
    if (expiration <= Date.now() + 30000) fail('UPSTREAM_TOKEN_EXPIRED', 502);
    expires_at = new Date(expiration).toISOString();
  } else if (config.kind === 'authorized-json') fail('EXPIRY_REQUIRED', 502);
  // Resolver CORS is distinct from CORS on every manifest, segment and subtitle.
  if (config.browser_cors_confirmed !== true) fail('MEDIA_CORS_UNCONFIRMED', 422);
  return {success:true, provider:p.provider, type:data.type, url:url.href, expires_at,
    native_playable:true, headers_required:false, refreshable:config.kind === 'authorized-json'};
}
export function createWorker(fetcher = fetch) {
  return {async fetch(request, env) {
    const origin = request.headers.get('Origin'); const allowed = split(env.ALLOWED_ORIGINS);
    const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',Vary:'Origin','X-Content-Type-Options':'nosniff'};
    if (origin && allowed.includes(origin)) Object.assign(headers, {'Access-Control-Allow-Origin':origin,
      'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'600'});
    const reply = (data, status = 200) => new Response(JSON.stringify(data), {status,headers});
    try {
      if (origin && !allowed.includes(origin)) fail('ORIGIN_NOT_ALLOWED', 403);
      if (request.method === 'OPTIONS') return new Response(null, {status:204,headers});
      if (request.method !== 'GET') fail('METHOD_NOT_ALLOWED', 405);
      const url = new URL(request.url);
      if (url.pathname === '/health') return reply({success:true,service:'yqxxyy-video-resolver',version:1});
      if (!['/api/resolve','/api/providers'].includes(url.pathname)) fail('NOT_FOUND', 404);
      const p = url.pathname === '/api/resolve' ? parameters(url) : null;
      if (!env.RESOLVE_RATE_LIMITER?.limit) fail('RATE_LIMIT_NOT_CONFIGURED', 503);
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      if (!(await env.RESOLVE_RATE_LIMITER.limit({key:'ip:'+ip})).success) fail('RATE_LIMITED', 429);
      const user = await authorize(request, env, fetcher);
      if (!(await env.RESOLVE_RATE_LIMITER.limit({key:'user:'+user})).success) fail('RATE_LIMITED', 429);
      if (p) return reply(await resolve(p, env, fetcher));
      const rows = await database(env, fetcher, 'movie_source_providers?select=id,name&enabled=eq.true&order=sort_order.asc,id.asc&limit=100');
      const providers = Object.entries(settings(env)).filter(([,x]) => x.enabled && x.authorization_confirmed === true)
        .map(([id,x]) => ({id,name:x.name || id,mode:'native'}));
      for (const row of rows) providers.push({id:'managed-'+row.id,name:row.name,mode:'embed'});
      return reply({success:true,providers});
    } catch (error) {
      return reply({success:false,error:{code:error instanceof ResolverError ? error.code : 'UPSTREAM_UNAVAILABLE'}}, error instanceof ResolverError ? error.status : 502);
    }
  }};
}
export default createWorker();
