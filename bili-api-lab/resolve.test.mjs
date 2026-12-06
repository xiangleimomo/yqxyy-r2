import {test} from 'node:test';import assert from 'node:assert/strict';import handler,{resolveSample} from './netlify/functions/resolve.mjs';
const data=d=>Response.json({code:0,data:d});
const view={title:'test',state:0,rights:{pay:0},pages:[{cid:123}]};
const src={id:32,codecs:'avc1.64001e',baseUrl:'https://a.bilivideo.com/v.m4s'};
const aud={id:30280,codecs:'mp4a.40.2',baseUrl:'https://a.bilivideo.com/a.m4s'};
test('compatible DASH, subtitle timeline reference',async()=>{const r=await resolveSample(async u=>u.pathname.endsWith('/view')?data(view):u.pathname.endsWith('/playurl')?data({dash:{video:[src],audio:[aud]}}):data({subtitle:{subtitles:[{lan:'en',lan_doc:'English',subtitle_url:'//aisubtitle.hdslb.com/a.json'}]}}));assert.equal(r.source.type,'dash');assert.equal(r.tracks.length,1);assert.equal(r.steps.at(-1).ok,true)});
test('403 stops, no fallback request',async()=>{let n=0;const r=await resolveSample(async u=>{n++;return u.pathname.endsWith('/view')?data(view):new Response('',{status:403})});assert.equal(n,2);assert.equal(r.source,null);assert.equal(r.steps[1].http,403)});
test('paid video does not request streams',async()=>{let n=0;const r=await resolveSample(async()=>{n++;return data({...view,rights:{pay:1}})});assert.equal(n,1);assert.equal(r.source,null)});
test('bad BV rejected',async()=>{const r=await handler(new Request('https://example.com/?bvid=bad'));assert.equal(r.status,400)});
