import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {language,parse,convert,validateJob,verifyCatalog,processJob} from '../scripts/film-subtitles.mjs';
const subtitle='1\n00:00:01,000 --> 00:00:02,500\nHello\n';
const hash=x=>createHash('sha256').update(x).digest('hex');
const job=()=>({schemaVersion:1,tmdbId:862,movieId:'toy-story-1',catalogKey:'data/movies/toy-story/movies.json',durationMs:10000,mediaVersion:'synthetic-test-only',rights:{holder:'TEST',evidenceRef:'fixture',reviewed:true,allowConversion:true,allowR2Redistribution:true},tracks:['en-US','zh-CN'].map(language=>({language,format:'srt',url:'https://example.test/'+language,sha256:hash(subtitle)}))});
test('language tags require explicit English and Chinese metadata',()=>{
  assert.equal(language('eng'),'en');assert.equal(language('zh_Hant'),'zh');
  assert.throws(()=>language('English'));assert.throws(()=>language('fr'));
});
test('SRT VTT and JSON preserve timeline and multiline text',()=>{
  const cues=parse(subtitle,10000),output=convert(cues);
  assert.deepEqual(parse(output.vtt,10000),cues);assert.deepEqual(parse(output.srt,10000),cues);
  assert.deepEqual(JSON.parse(output.json).cues,cues);
  assert.equal(parse('WEBVTT\n\n00:01.000 --> 00:02.000\n你好',10000)[0].text,'你好');
});
test('reject malformed, reversed, unsorted, out-of-duration and segmented timelines',()=>{
  for(const text of ['1\n00:00:03,000 --> 00:00:02,000\nx','1\n00:61:01,000 --> 00:62:01,000\nx','1\n00:00:01,000 --> 00:00:11,000\nx',subtitle+'\n2\n00:00:00,000 --> 00:00:01,000\nx','WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:90000\n\n00:00:01.000 --> 00:00:02.000\nx','garbage',subtitle.replace('Hello','<b>Hello</b>')])assert.throws(()=>parse(text,10000));
});
test('authorization and exact live TMDB mapping gate processing',()=>{
  const j=job();validateJob(j);delete j.rights.allowR2Redistribution;assert.throws(()=>validateJob(j));
  assert.throws(()=>verifyCatalog(job(),[{id:'toy-story-1',tmdbId:863}]));
  assert.throws(()=>verifyCatalog(job(),[{id:'toy-story-1'}]));
  assert.throws(()=>validateJob({...job(),catalogKey:'data/../movies.json'}));
});
test('create-only upload, verified skip, corruption detection and dry-run isolation',async()=>{
  const realFetch=globalThis.fetch,objects=new Map(),writes=[];
  const dir=await mkdtemp(join(tmpdir(),'film-test-'));globalThis.fetch=async()=>new Response(subtitle);
  objects.set(job().catalogKey,JSON.stringify({movies:[{id:'toy-story-1',tmdbId:862}]}));
  const r2=async(key,opts)=>{
    if(opts.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404});
    writes.push(key);assert.equal(opts.headers['If-None-Match'],'*');
    if(objects.has(key))return new Response('',{status:412});objects.set(key,opts.body);return new Response('');
  };
  try{
    const dry=await processJob(job(),{r2,out:dir});assert.equal(dry.status,'validated_dry_run');assert.equal(writes.length,0);
    const first=await processJob(job(),{r2,out:dir,publish:true});assert.equal(first.status,'uploaded_verified');assert.equal(writes.length,7);
    assert.ok(writes.at(-1).endsWith('complete.json'));
    const second=await processJob(job(),{r2,out:dir,publish:true});assert.equal(second.status,'skipped_verified');assert.equal(writes.length,7);
    objects.set(writes[0],'corrupt');await assert.rejects(processJob(job(),{r2,out:dir,publish:true}),/readback mismatch/);
  }finally{globalThis.fetch=realFetch;await rm(dir,{recursive:true,force:true});}
});
test('source mismatch stops before any R2 write',async()=>{
  const realFetch=globalThis.fetch;globalThis.fetch=async()=>new Response('wrong');let writes=0;
  try{await assert.rejects(processJob(job(),{r2:async(_,opts)=>{if(opts.method!=='GET')writes++;return new Response(JSON.stringify([{id:'toy-story-1',tmdbId:862}]));}}),/checksum mismatch/);assert.equal(writes,0);}
  finally{globalThis.fetch=realFetch;}
});
