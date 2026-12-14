import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {planWatchEnable,applyWatchEnable} from './publish-three-kingdoms-watch.mjs';
const make=(episodeId,sourceContentId)=>({episodeId,sourceContentId,storyBook:{contentId:sourceContentId},modules:{watch:false,read:true,quiz:true},video:{source:'direct-mp4',hlsUrl:'https://example.test/valid.m3u8'},subtitleTracks:{english:'en',chinese:'zh',englishChinese:'bi'}});
const fixture=[make(7,'C0013403'),make(8,'C0013404'),make(9,'C0013405')];
const raw=JSON.stringify(fixture);
const sha=s=>createHash('sha256').update(s).digest('hex');
const manifest={authorization:'Sentinel_cc9e3c424cec8191aa7ec396afa0d0e8',reviewStatus:'approved',beforeSha256:sha(raw),afterSha256:sha(planWatchEnable(raw))};
function mock(text=raw){
 const key='data/three-kingdoms/episodes.json',ops=[],objects=new Map([[key,{text,etag:'"old"'}]]);
 return {ops,key,objects,get:async(k)=>objects.get(k),head:async(k)=>objects.get(k),put:async(k,text,headers)=>{ops.push([k,headers]);if(k===key)assert.equal(headers['If-Match'],'"old"');else assert.equal(headers['If-None-Match'],'*');objects.set(k,{text,etag:'"written"'});}};
}
test('only the two watch flags change',()=>{const expected=structuredClone(fixture);expected[0].modules.watch=expected[1].modules.watch=true;assert.deepEqual(JSON.parse(planWatchEnable(raw)),expected);});
test('reject duplicate, missing or mismatched content and absent playback',()=>{assert.throws(()=>planWatchEnable(JSON.stringify([...fixture,fixture[0]])),/duplicate/);assert.throws(()=>planWatchEnable(JSON.stringify(fixture.slice(1))),/Missing/);const m=structuredClone(fixture);m[0].storyBook.contentId='C0013397';assert.throws(()=>planWatchEnable(JSON.stringify(m)),/identity/);m[0]=make(7,'C0013403');delete m[0].video.hlsUrl;assert.throws(()=>planWatchEnable(JSON.stringify(m)),/HLS/);});
test('back up original and require conditional write followed by readback',async()=>{const store=mock();const r=await applyWatchEnable({manifest,store,allowPublish:true});assert.equal(r.status,'watch_enabled_verified');assert.equal(store.objects.get(r.backup).text,raw);assert.equal(store.objects.get(store.key).text,planWatchEnable(raw));assert.deepEqual(store.ops.map(x=>x[0]),[r.backup,store.key]);});
test('unreviewed or changed index does not write',async()=>{const store=mock(raw+' ');await assert.rejects(()=>applyWatchEnable({manifest,store,allowPublish:true}),/no longer/);assert.equal(store.ops.length,0);const s=mock();await assert.rejects(()=>applyWatchEnable({manifest,store:s}),/disabled/);assert.equal(s.ops.length,0);});
