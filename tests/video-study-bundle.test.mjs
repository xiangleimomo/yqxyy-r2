import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareUpload } from '../netlify/lib/video-study-bundle.mjs';
import A from '../assets/video-study/v1-admin-core.js';
const en=[{start_ms:0,end_ms:1000,text:'Hello'}],zh=[{start_ms:0,end_ms:1000,text:'你好'}];
const generated=A.create({id:'sample',title_zh:'示例',cefr:'A2',category:'动画',media:{type:'bilibili',url:'BV1234567890?p=2'},en,zh});
const payload={authorized:true,course:generated.pack,tracks:generated.tracks};
test('R2 stores two independent tracks and package last; content-addressed retry',()=>{
 const b=prepareUpload(payload),c=prepareUpload(payload);
 assert.equal(b.path,c.path);assert.equal(b.objects.length,3);
 assert.match(b.objects[0].key,/\/en\.json$/);assert.match(b.objects[1].key,/\/zh\.json$/);assert.match(b.objects[2].key,/\/course\.json$/);
 assert.deepEqual(JSON.parse(b.objects[0].body).cues,en);assert.deepEqual(JSON.parse(b.objects[1].body).cues,zh);
 const pack=JSON.parse(b.objects[2].body);assert.equal(pack.media.subtitle_tracks.en,'/'+b.objects[0].key);assert.equal(pack.media.subtitle_tracks.zh,'/'+b.objects[1].key);assert.equal(pack.subtitles[0].zh,'你好');
});
test('requires explicit authorization and both valid aligned tracks',()=>{assert.throws(()=>prepareUpload({...payload,authorized:false}));assert.throws(()=>prepareUpload({...payload,tracks:{en,zh:[]}}))});
test('existing linked track paths preserved only within same course',()=>{const b=prepareUpload(payload),pack=JSON.parse(b.objects[2].body);const next=prepareUpload({authorized:true,course:pack});assert.deepEqual(next.tracks,b.tracks);assert.equal(next.objects.length,1);assert.throws(()=>prepareUpload({authorized:true,course:{...pack,media:{...pack.media,subtitle_tracks:{...pack.media.subtitle_tracks,zh:'/data/video-study/published/other/00000000000000000000/zh.json'}}}}))});
