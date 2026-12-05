import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker, resolve, parameters, safeUrl} from '../src/index.mjs';

const p={provider:'licensed',tmdb:'671',media_type:'movie'};
const config={enabled:true,authorization_confirmed:true,kind:'authorized-json',
  movie_endpoint:'https://license.example.com/movie/{tmdbId}',tv_endpoint:'https://license.example.com/tv/{tmdbId}/{seasonNumber}/{episodeNumber}',
  api_hosts:['license.example.com'],media_hosts:['media.example.com'],browser_cors_confirmed:true,credential_binding:'LICENSE_TOKEN'};
const env={SUPABASE_URL:'https://aswyecjfjayvrlijmwzl.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public-key',
  ALLOWED_ORIGINS:'https://yqxxyy.netlify.app',ALLOWED_EMBED_HOSTS:'embed.example.com',
  RESOLVE_RATE_LIMITER:{limit:async()=>({success:true})},
  LICENSE_TOKEN:'secret-server-key',AUTHORIZED_PROVIDERS:JSON.stringify({licensed:config})};
const media=()=>({type:'hls',url:'https://media.example.com/master.m3u8?token=private',expires_at:new Date(Date.now()+120000).toISOString()});
const response=data=>Response.json(data);
test('strict movie/TV parameters, rejects duplicate and arbitrary fetch targets',()=>{
  assert.equal(parameters(new URL('https://resolver/api/resolve?tmdb=671&provider=licensed')).tmdb,'671');
  for(const query of ['tmdb=0&provider=licensed','tmdb=671&tmdb=672&provider=licensed','tmdb=671&provider=licensed&url=https://internal','tmdb=671&provider=licensed&media_type=tv&season=1','tmdb=671&provider=licensed&season=1'])
    assert.throws(()=>parameters(new URL('https://resolver/api/resolve?'+query)));
});
test('URL safety rejects HTTP, credentials, ports, IPs, local hosts and unapproved domains',()=>{
  for(const value of ['http://media.example.com/a','https://user:pass@media.example.com/a','https://media.example.com:444/a','https://127.0.0.1/a','https://localhost/a','https://media.example.com.evil.org/a','https://[::1]/a'])
    assert.throws(()=>safeUrl(value,['media.example.com','127.0.0.1','localhost','[::1]']));
});
test('authorized JSON issues a fresh URL each time, passes only service credentials',async()=>{
  let calls=0;
  const fetcher=async(url,options)=>{
    assert.equal(String(url),'https://license.example.com/movie/671');
    assert.deepEqual(options.headers,{Accept:'application/json',Authorization:'Bearer secret-server-key'});
    assert.equal(options.redirect,'manual');calls++;return response(media());
  };
  const a=await resolve(p,env,fetcher);await resolve(p,env,fetcher);
  assert.equal(calls,2);assert.equal(a.native_playable,true);assert.equal(a.refreshable,true);
  assert.equal(JSON.stringify(a).includes('secret-server-key'),false);
});
test('TV endpoint uses matching season and episode',async()=>{
  await resolve({...p,media_type:'tv',season:'2',episode:'3'},env,async url=>{
    assert.equal(String(url),'https://license.example.com/tv/671/2/3');return response(media());
  });
});
test('authorization, DRM, binding, headers, CORS and expiry fail closed',async()=>{
  for(const change of [{authorization_confirmed:false},{drm:true},{ip_bound:true},{session_bound:true},{browser_cors_confirmed:false}]){
    await assert.rejects(resolve(p,{...env,AUTHORIZED_PROVIDERS:JSON.stringify({licensed:{...config,...change}})},async()=>response(media())));
  }
  for(const change of [{drm:true},{headers:{Cookie:'private'}},{headers_required:true},{expires_at:null},{expires_at:'invalid'},{expires_at:new Date(Date.now()-1).toISOString()},{url:'https://unapproved.example.com/a'},{type:'embed'}])
    await assert.rejects(resolve(p,env,async()=>response({...media(),...change})));
});
test('redirects and oversized upstream JSON are not followed or exposed',async()=>{
  await assert.rejects(resolve(p,env,async()=>new Response(null,{status:302,headers:{Location:'https://internal'}})));
  await assert.rejects(resolve(p,env,async()=>response({payload:'x'.repeat(262145)})));
});
test('existing Supabase provider rows remain iframe-only and use public key',async()=>{
  const result=await resolve({...p,provider:'managed-12'},env,async(url,options)=>{
    assert.equal(options.headers.apikey,'public-key');assert.ok(String(url).includes('id=eq.12'));
    return response([{id:12,movie_url:'https://embed.example.com/movie/{tmdbId}',enabled:true}]);
  });
  assert.equal(result.type,'embed');assert.equal(result.native_playable,false);assert.equal(result.url,'https://embed.example.com/movie/671');
});
test('API verifies Supabase user, CORS, no-store and sanitized errors',async()=>{
  const worker=createWorker(async url=>String(url).includes('/auth/v1/user')?response({id:'viewer'}):response(media()));
  const headers={Origin:'https://yqxxyy.netlify.app',Authorization:'Bearer '+'a'.repeat(30)};
  const url='https://resolver/api/resolve?tmdb=671&provider=licensed';
  const success=await worker.fetch(new Request(url,{headers}),env);
  assert.equal(success.status,200);assert.equal(success.headers.get('Cache-Control'),'no-store');
  assert.equal(success.headers.get('Access-Control-Allow-Origin'),headers.Origin);
  assert.equal((await worker.fetch(new Request(url),env)).status,401);
  assert.equal((await worker.fetch(new Request(url,{headers:{...headers,Origin:'https://evil.org'}}),env)).status,403);
  assert.equal((await worker.fetch(new Request(url,{method:'POST',headers}),env)).status,405);
  assert.equal((await worker.fetch(new Request(url,{method:'OPTIONS',headers}),env)).status,204);
  const failed=await createWorker(async()=>{throw Error('secret-server-key');}).fetch(new Request(url,{headers}),env);
  assert.equal((await failed.text()).includes('secret-server-key'),false);
});
test('direct rule reflects changes on next request, does not invent expiry',async()=>{
  const e={...env,AUTHORIZED_PROVIDERS:JSON.stringify({'direct-rule':{...config,kind:'template'}})};
  let source='https://media.example.com/{tmdbId}/master.m3u8';
  const fetcher=async()=>response([{enabled:true,movie_url:source}]);
  const a=await resolve({...p,provider:'direct-rule'},e,fetcher);
  source='https://media.example.com/new/{tmdbId}/master.m3u8';
  const b=await resolve({...p,provider:'direct-rule'},e,fetcher);
  assert.notEqual(a.url,b.url);assert.equal(b.expires_at,null);assert.equal(b.refreshable,false);
});
test('rate limit fails closed without binding and rejects excess requests',async()=>{
  const url='https://resolver/api/resolve?tmdb=671&provider=licensed';
  const worker=createWorker(async()=>{throw Error('must not call upstream');});
  assert.equal((await worker.fetch(new Request(url),{...env,RESOLVE_RATE_LIMITER:null})).status,503);
  assert.equal((await worker.fetch(new Request(url),{...env,RESOLVE_RATE_LIMITER:{limit:async()=>({success:false})}})).status,429);
});
