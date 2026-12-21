import test from 'node:test';
import assert from 'node:assert/strict';
import { checkStoryRequest, storyAdmin, storyCookie, storySession, verifyStoryToken } from '../netlify/lib/story-access.mjs';
import { serveData } from '../netlify/lib/r2-proxy.mjs';

const origin = 'https://app.example.test';
const token = 'test.token.value';
const admin = {id:'a', app_metadata:{site_admin:true}};
const allowed = {id:'b', email:'MEMBER@example.test', email_confirmed_at:'2026-12-21'};
const ordinary = {id:'c', email:'other@example.test', email_confirmed_at:'2026-12-21', user_metadata:{site_admin:true}};
const verify = (user, status=200, override=null, decisionStatus=200) => t => verifyStoryToken(t,{
  allowedEmails:'member@example.test',
  fetcher:async (url,opts)=>{
    if (url.endsWith('/rest/v1/rpc/story_access_decision')) {
      assert.equal(opts.method,'POST');
      assert.equal(opts.headers.Authorization,'Bearer '+token);
      return Response.json(override,{status:decisionStatus});
    }
    assert.match(url,/^https:\/\/[^/]+\.supabase\.co\/auth\/v1\/user$/);
    assert.equal(opts.headers.Authorization,'Bearer '+token);
    return Response.json(user,{status});
  }
});
const request = (path, options) => new Request(origin+path,options);
const withCookie = {cookie:storyCookie+'='+token};
const pass = (_,options) => {
  assert(!options.headers.has('cookie'));
  assert(!options.headers.has('authorization'));
  return Response.json({loaded:true});
};

test('confirmed allowlisted account and verified admin only',async()=>{
  assert.equal(await verify(admin)(token),204);
  assert.equal(await verify(allowed)(token),204);
  assert.equal(await verify(ordinary)(token),403);
  assert.equal(await verify({...allowed,email_confirmed_at:null})(token),403);
  assert.equal(await verify({...admin,is_anonymous:true})(token),401);
  assert.equal(await verify(admin,401)(token),401);
  assert.equal(await verify(admin,500)(token),503);
  assert.equal(await verify(admin)('not-a-jwt'),401);
});

test('session exchange requires same origin and keeps token in HttpOnly cookie, not in response body',async()=>{
  const post = (originHeader) => request('/data/_story-access',{method:'POST',headers:{Origin:originHeader,Authorization:'Bearer '+token}});
  assert.equal((await storySession(post('https://other.example.test'),verify(admin))).status,403);
  const success=await storySession(post(origin),verify(allowed));
  assert.equal(success.status,204);
  assert.match(success.headers.get('set-cookie'),/^__Host-sf-story=test\.token\.value; Path=\/; Max-Age=3600; Secure; HttpOnly; SameSite=Strict$/);
  assert.equal(await success.text(),'');
  const blocked=await storySession(post(origin),verify(ordinary));
  assert.equal(blocked.status,403);
  assert.match(blocked.headers.get('set-cookie'),/Max-Age=0/);
  const cleared=await storySession(request('/data/_story-access',{method:'DELETE',headers:{Origin:origin}}));
  assert.equal(cleared.status,204);
  assert.match(cleared.headers.get('set-cookie'),/Max-Age=0/);
});

test('protected catalogue, old course URLs, encoded paths, HEAD, ranges and backups do not read R2 anonymously',async()=>{
  let count=0;
  const fetcher=(_,o)=>{count++;return pass(_,o);};
  for(const url of ['/data/series-list.json','/data/search-index.json','/data/littlefox-episode-pdfs.json',
                    '/data/journey-to-the-west/episodes.json','/data/three-kingdoms/subtitles/001.vtt',
                    '/data/little-fox-x/audio/001.mp3','/data/%6cittle-fox-x%2fepisodes.json',
                    '/data/__littlefox-sync/backups/day/little-fox-x/episodes.json',
                    '/data/__course-backups/run/little-fox-x/episodes.json']){
    for(const method of ['GET','HEAD']) {
      const res=await serveData(request(url,{method,headers:{range:'bytes=0-4'}}),fetcher);
      assert.equal(res.status,401,url);
      assert.equal(res.headers.get('cache-control'),'private, no-store');
    }
  }
  assert.equal(count,0);
});

test('prefetch and authorized requests never expose credentials to R2; other modules are unaffected',async()=>{
  const checked = user => r => checkStoryRequest(r,verify(user));
  const req=()=>request('/data/little-fox-x/episodes.json',{headers:withCookie});
  assert.equal((await serveData(req(),pass,checked(ordinary))).status,403);
  for (const user of [admin,allowed]){
    const res=await serveData(req(),pass,checked(user));
    assert.equal(res.status,200);
    assert.equal(res.headers.get('vary'),'Cookie');
    assert.deepEqual(await res.json(),{loaded:true});
  }
  assert.equal((await serveData(request('/data/__littlefox-sync/backups/day/a',{headers:withCookie}),pass,checked(admin))).status,404);
  for (const file of ['movie-library/v2/index.json','reading/v2/index.json','books.json','video-study/catalog-v2.json','announcements/v1/index.json'])
    assert.equal((await serveData(request('/data/'+file),pass,()=>{assert.fail('unrelated module');})).status,200);
});

test('permission changes apply on next request, and explicit denial overrides legacy access',async()=>{
  assert.equal(await verify(ordinary,200,true)(token),204);
  assert.equal(await verify(allowed,200,false)(token),403);
  assert.equal(await verify(allowed,200,null,503)(token),503);
  assert.equal(await verify(ordinary,200,{})(token),503);
  assert.equal(await verify({...ordinary,email_confirmed_at:null},200,true)(token),403);
});

test('only a verified administrator can list, grant, or revoke from same origin',async()=>{
  const make = (action,email='other@example.test',at=origin) => request('/data/_story-access-admin',{
    method:'POST',headers:{Origin:at,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({action,email})
  });
  const rows = [{email:'member@example.test',enabled:false},{email:'other@example.test',enabled:true}];
  let rpcCalls=0;
  const deps = user=>({allowedEmails:'member@example.test,legacy@example.test',fetcher:async(url,opts)=>{
    assert.equal(opts.headers.Authorization,'Bearer '+token);
    if (url.endsWith('/auth/v1/user')) return Response.json(user);
    assert.match(url,/story_access_manage$/); rpcCalls++;
    const {p_action,p_email}=JSON.parse(opts.body);
    if (p_action==='list') return Response.json(rows);
    return Response.json({email:p_email,enabled:p_action==='grant'});
  }});
  assert.equal((await storyAdmin(make('grant',undefined,'https://other.example.test'),deps(admin))).status,403);
  assert.equal((await storyAdmin(make('list'),deps(ordinary))).status,403);
  assert.equal((await storyAdmin(make('list'),deps({}))).status,401);
  assert.equal((await storyAdmin(make('grant','not an email'),deps(admin))).status,400);
  assert.equal(rpcCalls,0);
  const read=await storyAdmin(make('list'),deps(admin));
  assert.equal(read.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await read.json(),[
    {email:'legacy@example.test',enabled:true,source:'legacy'},
    {email:'member@example.test',enabled:false,source:'dynamic'},
    {email:'other@example.test',enabled:true,source:'dynamic'}
  ]);
  assert.deepEqual(await (await storyAdmin(make('grant'),deps(admin))).json(),{email:'other@example.test',enabled:true});
  assert.deepEqual(await (await storyAdmin(make('revoke'),deps(admin))).json(),{email:'other@example.test',enabled:false});
  assert.equal(rpcCalls,3);
});
