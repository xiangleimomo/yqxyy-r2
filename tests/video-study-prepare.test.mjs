import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceTask,makeManifest,sha} from '../supabase/functions/video-study-source/protocol.mjs';
import {prepareTask} from '../automation/video-study/prepare.mjs';

function fixture({withZh=true}={}){
  const input={
    authorized:true,
    course_id:'vs-test-course',
    title_zh:'测试精读课程',
    title_en:'Test Reading Course',
    category:'英语学习',
    cefr_hint:'A1',
    cover_url:'',
    duration_seconds:8,
    video:{type:'bilibili',url:'https://www.bilibili.com/video/BV1gF4y1Y7wc/?p=1'},
    en:[{start_ms:0,end_ms:1800,text:'Hello, world.'},{start_ms:1900,end_ms:3600,text:'How are you?'}],
    zh:withZh?[{start_ms:0,end_ms:1800,text:'你好，世界。'},{start_ms:1900,end_ms:3600,text:'你好吗？'}]:[]
  };
  const task=sourceTask(input);
  const urls={en:'https://u.pone.rs/en-test.json',zh:withZh?'https://u.pone.rs/zh-test.json':null};
  const manifest=makeManifest(task,urls),rawManifest=JSON.stringify(manifest);
  const rawEn=JSON.stringify(task.tracks.en),rawZh=task.tracks.zh?JSON.stringify(task.tracks.zh):null;
  const request={schemaVersion:1,kind:'video_study_prepare_request',authorized:true,task_id:task.task_id,course_id:input.course_id,title_zh:input.title_zh,source_url:'https://u.pone.rs/source-test.json',source_sha256:sha(rawManifest),en_count:2,zh_count:withZh?2:0};
  const data=new Map([[request.source_url,rawManifest],[urls.en,rawEn],[urls.zh,rawZh]]);
  const http=async url=>new Response(data.get(url)??'not found',{status:data.has(url)?200:404,headers:{'content-type':'application/json'}});
  return {request,http,rawManifest,rawEn,rawZh};
}

test('prepareTask validates Pone source and creates stable aligned cues',async()=>{
  const {request,http}=fixture();
  const {prepared,files}=await prepareTask(request,http);
  assert.equal(prepared.task.task_id,request.task_id);
  assert.equal(prepared.counts.en,2);
  assert.equal(prepared.counts.zh,2);
  assert.equal(prepared.counts.aligned,2);
  assert.equal(prepared.aligned_subtitles[0].id,'cue_00001');
  assert.equal(prepared.aligned_subtitles[1].zh,'你好吗？');
  assert.ok(files['aligned.txt'].includes('EN: Hello, world.'));
  assert.ok(files['aligned.txt'].includes('ZH: 你好，世界。'));
  assert.equal(files['source.json'].length>0,true);
});

test('prepareTask rejects a changed source manifest hash',async()=>{
  const {request,http}=fixture();
  await assert.rejects(()=>prepareTask({...request,source_sha256:'0'.repeat(64)},http),/SHA256 mismatch/);
});

test('prepareTask rejects source metadata that differs from the request',async()=>{
  const {request,http}=fixture();
  await assert.rejects(()=>prepareTask({...request,title_zh:'伪造标题'},http),/metadata differs/);
});

test('prepareTask supports English-only material and marks translation as missing',async()=>{
  const {request,http}=fixture({withZh:false});
  const {prepared,files}=await prepareTask(request,http);
  assert.equal(prepared.counts.zh,0);
  assert.equal(prepared.counts.aligned,0);
  assert.equal(files['zh.json'],undefined);
  assert.ok(files['aligned.txt'].includes('[待补译 / 未对齐]'));
});

test('prepareTask rejects mismatched subtitle content hash',async()=>{
  const {request,http}=fixture();
  const original=http;
  const broken=async url=>url==='https://u.pone.rs/en-test.json'?new Response('{"language":"en","cues":[]}',{status:200}):original(url);
  await assert.rejects(()=>prepareTask(request,broken),/Subtitle digest mismatch/);
});

test('source Chinese preview is assigned at most once across adjacent English cues',async()=>{
 const C=await import('../assets/video-study/v1-core.js');
 const en=[{start_ms:0,end_ms:1000,text:'A'},{start_ms:1000,end_ms:2000,text:'B'}],zh=[{start_ms:900,end_ms:1900,text:'跨句'}];
 assert.deepEqual(C.default.projectSubtitles(en,zh).map(x=>x.zh),['','跨句']);
});
