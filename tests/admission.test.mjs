import test from 'node:test';
import assert from 'node:assert/strict';
import guard from '../netlify/edge-functions/admission.js';
const site='https://yqxxyy.netlify.app';
const ctx={next:async()=>new Response('protected')};
test('anonymous access and deep links',async()=>{
 for(const path of ['/data/series-list.json','/book-download/x','/.netlify/functions/x','/shiguang/','/assets/a','/arcade/x']){
  for(const method of ['GET','HEAD'])assert.equal((await guard(new Request(site+path,{method}),ctx)).status,401);
 }
 const html=await (await guard(new Request(site),ctx)).text();
 assert.match(html,/仅限管理员/);assert.doesNotMatch(html,/signUp|注册/);
});
test('admin check, rejection, no cache, session clearing',async t=>{
 const headers={cookie:'__Host-yqx=x.y.z'};
 const read=()=>guard(new Request(site+'/data/series-list.json',{headers}),ctx);
 t.mock.method(globalThis,'fetch',async()=>Response.json({enabled:true,admin:false}));
 assert.equal((await read()).status,403);
 globalThis.fetch.mock.mockImplementation(async()=>Response.json({admin:true,enabled:true}));
 const r=await read();assert.equal(await r.text(),'protected');assert.match(r.headers.get('cache-control'),/no-store/);
 const post=origin=>guard(new Request(site+'/_admission',{method:'POST',headers:{origin}}),ctx);
 assert.equal((await post('https://example.org')).status,403);
 assert.match((await post(site)).headers.get('set-cookie'),/Max-Age=0/);
 globalThis.fetch.mock.mockImplementation(async()=>{throw Error()});
 assert.equal((await read()).status,503);
});