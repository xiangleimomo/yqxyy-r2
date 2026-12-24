import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceTask,makeManifest,sha,validateManifest} from '../supabase/functions/video-study-source/protocol.mjs';
import {makeHandler} from '../supabase/functions/video-study-source/handler.mjs';
import {publish,INDEX,buildCourse,selectSeries,checkPublicMovie,verifyCourseReadback} from '../automation/video-study/publish.mjs';
const input={authorized:true,course_id:'vs-test',title_zh:'示例',title_en:'Sample',category:'英语学习',cefr_hint:'A2',cover_url:'',duration_seconds:2,video:{type:'bilibili',url:'https://www.bilibili.com/video/BV1234567890/?p=1'},en:[{start_ms:0,end_ms:1000,text:'Hello'}],zh:[]};
const task=sourceTask(input),manifest=makeManifest(task,{en:'https://u.pone.rs/eng.json',zh:null}),raw=JSON.stringify(manifest);
const out={schemaVersion:1,reviewStatus:'approved',authorized:true,task_id:task.task_id,course_id:'vs-test',source_url:'https://u.pone.rs/source.json',source_sha256:sha(raw),cefr:'A1',reviewNotes:'Checked original source and teaching references',zh_by_cue:{cue_00001:'你好'},words:[{id:'w1',lemma:'hello',meaning_zh:'你好',frequency:'unknown',primary_cue_id:'cue_00001',cue_ids:['cue_00001']}],grammar:[{point_id:'g1',point_name:'Greeting',cue_ids:['cue_00001']}],quiz:[{id:'q1',type:'meaning_mcq',prompt:'Choose the greeting meaning',cue_ids:['cue_00001'],options:[{id:'a',text:'你好'},{id:'b',text:'再见'},{id:'c',text:'谢谢'},{id:'d',text:'晚安'}],correct_option_ids:['a']}]};
// Synthetic distinct questions for publishing tests, not real instructional content.
out.quiz=Array.from({length:10},(_,i)=>({...out.quiz[0],id:'q'+(i+1),prompt:'Fixture question '+(i+1)}));
test('source identity and missing Chinese supported, sensitive URLs rejected',()=>{assert.equal(task.task_id,sourceTask(input).task_id);assert.equal(manifest.tracks.zh,null);assert.equal(validateManifest(manifest).task_id,task.task_id);assert.throws(()=>sourceTask({...input,authorized:false}));assert.throws(()=>sourceTask({...input,video:{type:'hls',url:'https://example.org/a.m3u8?token=secret'}}));assert.throws(()=>sourceTask({...input,en:[]}))});
test('Pone-only stage validates admin before any uploads',async()=>{let called=false;const h=makeHandler({env:()=>'',fetcher:async()=>{called=true;throw Error('Unexpected')}});const r=await h(new Request('https://example.org',{method:'POST',body:JSON.stringify(input)}));assert.equal(r.status,401);assert.equal(called,false)});
test('GPT annotations must be reviewed, complete and aligned',()=>{const src={manifest,en:task.tracks.en.cues,zh:[]};assert.throws(()=>buildCourse({...out,reviewStatus:'draft'},src));assert.throws(()=>buildCourse({...out,zh_by_cue:{}},src));const b=buildCourse(out,src);assert.equal(b.pack.subtitles[0].zh,'你好');assert.equal(b.objects.length,3);assert.match(b.path,/course\.json$/)});
const http=async u=>new Response(u===out.source_url?raw:JSON.stringify(task.tracks.en),{status:200});
test('publish writes and verifies all objects before catalog, idempotent',async()=>{const values=new Map(),order=[];const store={get:async k=>values.get(k)??null,put:async(k,v)=>{order.push(k);values.set(k,v)}};const result=await publish(out,{store,http,publicRead:async(k,v)=>assert.equal(values.get(k),v)});assert.equal(result.status,'published_verified');assert.equal(order.at(-1),INDEX);assert.equal(JSON.parse(values.get(INDEX)).courses[0].task_id,task.task_id);const second=await publish(out,{store,http});assert.equal(second.status,'already_published_verified');assert.equal(order.length,4)});
test('R2 failure leaves catalog untouched',async()=>{const values=new Map(),store={get:async k=>values.get(k)??null,put:async(k,v)=>{if(k.endsWith('zh.json'))throw Error('R2 unavailable');values.set(k,v)}};await assert.rejects(publish(out,{store,http}));assert.equal(values.has(INDEX),false)});
test('manifest or subtitles modified cannot publish',async()=>{const store={get:async()=>null,put:async()=>assert.fail('unexpected write')};await assert.rejects(publish(out,{store,http:async()=>new Response('{}')}))});

test('Pone upload, verified readback, task registration, duplicate returns original task',async()=>{
 const blobs=new Map(),rows=new Map(),events=[];
 const fetcher=async (url,init={})=>{
  const u=String(url);
  if(u.endsWith('/auth/v1/user'))return Response.json({id:'test-user',app_metadata:{site_admin:true}});
  if(u.includes('/rest/v1/video_study_source_tasks')){
   if(init.method==='POST'){const row=JSON.parse(init.body);events.push('task');rows.set(row.task_id,{...row,stage:'pending'});return Response.json([rows.get(row.task_id)])}
   const id=new URL(u).searchParams.get('task_id').slice(3);return Response.json(rows.has(id)?[rows.get(id)]:[]);
  }
  if(u==='https://pone.rs/upload'){const f=init.body.get('files[]');events.push('upload:'+f.name);const link='https://u.pone.rs/file'+(blobs.size+1)+'.json';blobs.set(link,await f.text());return Response.json({success:true,files:[{url:link}]})}
  if(blobs.has(u)){events.push('read');return new Response(blobs.get(u))}
  throw Error('Unexpected request '+u)
 };
 const h=makeHandler({env:n=>n==='SUPABASE_URL'?'https://project.example':'public-key',fetcher});
 const req=()=>new Request('https://project.example/functions/v1/video-study-source',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify(input)});
 const first=await h(req());assert.equal(first.status,200);const d=await first.json();assert.equal(d.task.zh_count,0);assert.equal(blobs.size,2);assert.deepEqual(events,['upload:en.json','read','upload:source.json','read','task']);
 const next=await h(req());assert.equal(next.status,200);assert.equal((await next.json()).already_exists,true);assert.equal(blobs.size,2)
});
test('Pone JSON rejected uses text wrapper without changing JSON bytes',async()=>{
 const data=new Map(),events=[];const f=async (url,init={})=>{
  const u=String(url);
  if(u.endsWith('/auth/v1/user'))return Response.json({id:'test',app_metadata:{site_admin:true}});
  if(u.includes('/rest/v1/video_study_source_tasks'))return Response.json(init.method==='POST'?[JSON.parse(init.body)]:[]);
  if(u==='https://pone.rs/upload'){const file=init.body.get('files[]');events.push(file.name);if(file.name.endsWith('.json'))return new Response('',{status:415});const link='https://u.pone.rs/text'+data.size+'.txt';data.set(link,await file.text());return Response.json({success:true,files:[{url:link}]})}
  if(data.has(u))return new Response(data.get(u));throw Error('unexpected');
 };
 const h=makeHandler({env:n=>n==='SUPABASE_URL'?'https://project.example':'public-key',fetcher:f});
 const resp=await h(new Request('https://project.example',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify(input)}));
 assert.equal(resp.status,200);assert.deepEqual(events,['en.json','en.txt','source.json','source.txt']);
});

test('original Chinese track stays untouched even when GPT provides teaching translation',()=>{
 const en=[{start_ms:0,end_ms:1000,text:'Hello'},{start_ms:1000,end_ms:2000,text:'Again'}],zh=[{start_ms:800,end_ms:1900,text:'原始中文'}];
 const b=buildCourse(out,{manifest,en,zh});
 assert.deepEqual(JSON.parse(b.objects[1].body).cues,zh);
 assert.equal(b.pack.subtitles[0].zh,'你好');
 assert.equal(b.pack.subtitles[1].zh,'原始中文');
 assert.equal(JSON.parse(b.objects[1].body).origin,'source');
 const without=buildCourse({...out,zh_by_cue:{}},{manifest,en,zh});
 assert.equal(without.pack.subtitles[0].zh,'');
 assert.equal(without.pack.subtitles[1].zh,'原始中文');
});

test('New grammar reference contract rejects missing concrete curriculum link',()=>{
 const source={manifest,en:task.tracks.en.cues,zh:[]};
 assert.throws(()=>buildCourse({...out,grammar_reference_version:1},source),/Grammar point requires reviewed curriculum point/);
 const item={...out.grammar[0],curriculum_point_id:'L1-09',curriculum_point_name:'Test fixture only',explanation_zh:'Test fixture only'};
 const result=buildCourse({...out,grammar_reference_version:1,grammar:[item]},source);
 assert.equal(result.pack.grammar[0].curriculum_point_id,'L1-09');
});

test('formal publication rejects short or repeated quizzes',()=>{
 const src={manifest,en:task.tracks.en.cues,zh:[]};
 assert.throws(()=>buildCourse({...out,quiz:out.quiz.slice(0,9)},src),/10道独立/);
 const duplicate=out.quiz.map((q,i)=>i===9?{...q,prompt:out.quiz[0].prompt+'！'}:q);
 assert.throws(()=>buildCourse({...out,quiz:duplicate},src),/题目重复/);
 assert.equal(buildCourse(out,src).pack.quiz.length,10);
});

 test('movie source uses resource ID without requiring or retaining an M3U8',()=>{
 const id='tmdb-movie-269149',movieTask=sourceTask({...input,video:{type:'movie',movie_resource_id:id}}),movieManifest=makeManifest(movieTask,{en:'https://u.pone.rs/eng.json',zh:null});
 assert.deepEqual(validateManifest(movieManifest).meta.video,{type:'movie',movie_resource_id:id});
 assert.throws(()=>sourceTask({...input,video:{type:'movie',movie_resource_id:id,url:'https://example.org/a.m3u8'}}));
 const item={...out,task_id:movieTask.task_id,source_sha256:sha(JSON.stringify(movieManifest)),movie_resource_id:id,series_id:'film-tmdb269149',series_title_zh:'测试电影',episode_number:1,segment_start_ms:0,segment_end_ms:1000};
 const src={manifest:movieManifest,en:movieTask.tracks.en.cues,zh:[]};
 const built=buildCourse(item,src);assert.equal(built.pack.media.movie_resource_id,id);assert.equal(built.pack.media.video_url,undefined);
 assert.throws(()=>buildCourse({...item,movie_resource_id:'wrong-resource'},src),/must match/);
 assert.throws(()=>buildCourse({...item,movie_resource_id:undefined},src),/must match/);
 });
 test('batch selects only the requested series in episode order',()=>{
 const items=[{path:'b',out:{series_id:'film-tmdb269149',episode_number:2}},{path:'other',out:{series_id:'other',episode_number:1}},{path:'a',out:{series_id:'film-tmdb269149',episode_number:1}}];
 assert.deepEqual(selectSeries(items,'film-tmdb269149'),['a','b']);assert.deepEqual(selectSeries(items,'missing'),[]);
 assert.throws(()=>selectSeries([...items,items[0]],'film-tmdb269149'));
 assert.throws(()=>selectSeries(items,'../outbox'));
 });

test('unpublished movie stages verified objects without exposing it in catalogue; ready retry activates same revision',async()=>{
 const id='tmdb-movie-269149',t=sourceTask({...input,video:{type:'movie',movie_resource_id:id}}),m=makeManifest(t,{en:'https://u.pone.rs/eng.json',zh:null}),raw=JSON.stringify(m);
 const item={...out,task_id:t.task_id,source_sha256:sha(raw),movie_resource_id:id,series_id:'film-tmdb269149',series_title_zh:'测试电影',episode_number:1,segment_start_ms:0,segment_end_ms:1000};
 const values=new Map(),writes=[],store={get:async k=>values.get(k)??null,put:async(k,v)=>{writes.push(k);values.set(k,v)}};
 const http=async u=>new Response(u===item.source_url?raw:JSON.stringify(t.tracks.en));
 const deps={store,http,publicRead:async(k,v)=>assert.equal(values.get(k),v)};
 const first=await publish(item,{...deps,movieAvailability:async()=>({ready:false,reason:'movie_not_published_or_not_visible'})});
 assert.equal(first.status,'staged_verified');assert.equal(first.catalog_updated,false);assert.equal(values.has(INDEX),false);assert.equal(writes.length,3);
 const second=await publish(item,{...deps,movieAvailability:async()=>({ready:true})});
 assert.equal(second.status,'published_verified');assert.equal(second.path,first.path);assert.equal(writes.length,4);assert.equal(JSON.parse(values.get(INDEX)).courses[0].movie_resource_id,id);
 const third=await publish(item,{...deps,movieAvailability:async()=>({ready:true})});
 assert.equal(third.status,'already_published_verified');assert.equal(writes.length,4);
});
test('public movie readiness reads only the unified R2 catalogue and not Supabase',async()=>{
 const id='tmdb-movie-269149',hash='a'.repeat(64),row={id,published:true,media_type:'movie',tmdb_id:269149,detail_path:'/data/movie-library/v2/objects/'+hash+'.json'};
 const lookup=rows=>checkPublicMovie(id,{fetcher:async u=>{assert.match(u,/yqxxyy\.netlify\.app\/data\/movie-library\/v2\/index\.json$/);return Response.json({schemaVersion:2,version:hash,rows})}});
 assert.deepEqual(await lookup([]),{ready:false,reason:'movie_not_published_or_not_visible'});
 assert.deepEqual(await lookup([{...row,published:false}]),{ready:false,reason:'movie_not_published_or_not_visible'});
 assert.deepEqual(await lookup([{...row,media_type:'tv'}]),{ready:false,reason:'movie_not_published_or_not_visible'});
 assert.deepEqual(await lookup([row]),{ready:true});
 assert.deepEqual(await checkPublicMovie(id,{fetcher:async()=>new Response('',{status:503})}),{ready:false,reason:'movie_lookup_unavailable'});
});

test('offline course is preserved and not reported as published on retry',async()=>{
 const values=new Map(),writes=[],store={get:async k=>values.get(k)??null,put:async(k,v)=>{writes.push(k);values.set(k,v)}};
 const http=async u=>new Response(u===out.source_url?raw:JSON.stringify(task.tracks.en));
 await publish(out,{store,http});const catalog=JSON.parse(values.get(INDEX));catalog.courses[0].status='offline';values.set(INDEX,JSON.stringify(catalog));const n=writes.length;
 const result=await publish(out,{store,http});assert.equal(result.status,'offline_preserved');assert.equal(writes.length,n);assert.equal(JSON.parse(values.get(INDEX)).courses[0].status,'offline');
});

test('self-contained reviewed course publishes without administrator registration, inbox or remote source manifest',async()=>{
 const directTask=sourceTask({...input,course_id:'vs-bili-bv1234567890-p1'}),embedded=makeManifest(directTask,{en:'https://u.pone.rs/eng.json',zh:null});
 const item={...out,schemaVersion:2,course_id:directTask.meta.course_id,task_id:directTask.task_id,source_manifest:embedded,source_sha256:sha(JSON.stringify(embedded)),catalog_metadata:{featured:false,sort_order:7}};
 delete item.source_url;
 const values=new Map(),writes=[],calls=[],store={get:async k=>values.get(k)??null,put:async(k,v)=>{writes.push(k);values.set(k,v)}};
 const http=async u=>{calls.push(u);assert.equal(u,embedded.tracks.en.url);return new Response(JSON.stringify(directTask.tracks.en))};
 const result=await publish(item,{store,http,publicRead:async(k,v)=>assert.equal(values.get(k),v)});
 assert.equal(result.status,'published_verified');assert.equal(writes.at(-1),INDEX);assert.deepEqual(calls,[embedded.tracks.en.url]);
 const row=JSON.parse(values.get(INDEX)).courses[0],pack=JSON.parse(values.get(result.path.slice(1)));
 assert.equal(row.id,item.course_id);assert.equal(row.sort_order,7);assert.equal(row.title_zh,directTask.meta.title_zh);assert.equal(row.category,input.category);assert.equal(pack.media.bilibili_url,directTask.meta.video.url);assert.equal(pack.course.duration_seconds,2);assert.deepEqual(pack.source.source_manifest,embedded);
 assert.equal((await publish(item,{store,http})).status,'already_published_verified');assert.equal(writes.length,4);
 await assert.rejects(publish({...item,source_sha256:'0'.repeat(64)},{store,http}),/digest mismatch/);
 await assert.rejects(publish({...item,catalog_metadata:{featured:true,sort_order:0,status:'published'}},{store,http}),/catalogue metadata/);
 const extra={...embedded,unexpected:'private-data'};await assert.rejects(publish({...item,source_manifest:extra,source_sha256:sha(JSON.stringify(extra))},{store,http}),/Unexpected source manifest fields/);
 await assert.rejects(publish({...item,authorized:false},{store,http}),/Approved course/);
});

test('direct V2 film uses existing animated movie ID, never a playback URL or duplicate course registration',async()=>{
 const movieId='tmdb-movie-269149',courseId='vs-film-tmdb269149-ep01';
 const mt=sourceTask({...input,course_id:courseId,video:{type:'movie',movie_resource_id:movieId}}),embedded=makeManifest(mt,{en:'https://u.pone.rs/eng.json',zh:null});
 const item={...out,schemaVersion:2,course_id:courseId,task_id:mt.task_id,source_manifest:embedded,source_sha256:sha(JSON.stringify(embedded)),catalog_metadata:{featured:false,sort_order:0},series_id:'film-tmdb269149',series_title_zh:'测试电影',episode_number:1,segment_start_ms:0,segment_end_ms:1000};
 delete item.source_url;delete item.movie_resource_id;
 const values=new Map(),writes=[],reads=[],store={get:async k=>values.get(k)??null,put:async(k,v)=>{writes.push(k);values.set(k,v)}};
 const http=async u=>{reads.push(u);assert.equal(u,embedded.tracks.en.url);return new Response(JSON.stringify(mt.tracks.en))};
 const deps={store,http,movieAvailability:async id=>{assert.equal(id,movieId);return {ready:true}},publicRead:async(k,v)=>assert.equal(values.get(k),v)};
 const result=await publish(item,deps);assert.equal(result.status,'published_verified');
 const pack=JSON.parse(values.get(result.path.slice(1))),row=JSON.parse(values.get(INDEX)).courses[0];
 assert.equal(pack.media.movie_resource_id,movieId);assert.equal(row.movie_resource_id,movieId);assert.equal(pack.media.segment_start_ms,0);assert.equal(pack.media.segment_end_ms,1000);
 assert.equal('video_url' in pack.media,false);assert.equal('bilibili_url' in pack.media,false);assert.deepEqual(reads,[embedded.tracks.en.url]);
 assert.equal((await publish({...item,movie_resource_id:movieId},deps)).status,'already_published_verified');assert.equal(writes.length,4);
 await assert.rejects(publish({...item,movie_resource_id:'tmdb-movie-123'},deps),/identity mismatch/);
 await assert.rejects(publish({...item,segment_end_ms:0},deps),/absolute segment/);
 const wrong={...embedded,meta:{...embedded.meta,video:{...embedded.meta.video,url:'https://example.test/movie.m3u8'}}};
 await assert.rejects(publish({...item,source_manifest:wrong,source_sha256:sha(JSON.stringify(wrong))},deps));
});

const learningV3={
 words:[{lemma:'hello',cefr:'A1',ipa:'/həˈləʊ/',pos:'int.',meaning_zh:'你好',cue_ids:['cue_00001'],surface:'Hello'}],
 phrases_usage:[{expression:'hello as a greeting',school_level:'小学',explanation_zh:'见面时用来打招呼。',cue_ids:['cue_00001'],surface:'Hello'}],
 grammar:[{point_name:'独立感叹语',school_level:'拓展',explanation_zh:'这句话不需要补出主语和谓语也能独立使用。',cue_ids:['cue_00001'],surface:'Hello'}]
};
const sourceV3={manifest,en:task.tracks.en.cues,zh:[]};
test('V3 keeps V1 teaching unchanged and copies literal examples from original cue',()=>{
 const v1=buildCourse(out,sourceV3),v3=buildCourse({...out,learning_v3:learningV3},sourceV3);
 assert.notEqual(v1.path,v3.path);
 assert.equal(v3.pack.learning_v3.version,3);
 assert.deepEqual(v3.pack.learning_v3.words[0],{...learningV3.words[0],example_en:'Hello',example_zh:'你好'});
 for(const key of ['source','course','subtitles','words','grammar','quiz','quiz_fallbacks','review'])assert.deepEqual(v1.pack[key],v3.pack[key]);
 for(let i=0;i<2;i++)assert.equal(v1.objects[i].body,v3.objects[i].body);
 assert.equal(v1.pack.learning_v3,undefined);
});
test('uncapped V3 catalogue can have more than ten vocabulary points while legacy pane stays unchanged',()=>{
 const vocabulary=['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
 const source={...sourceV3,en:[{start_ms:0,end_ms:1000,text:vocabulary.join(' ')}]};
 const words=vocabulary.map((lemma,i)=>({lemma,cefr:i<6?'A1':'A2',ipa:'/'+lemma+'/',pos:'numeral',meaning_zh:'数词 '+(i+1),cue_ids:['cue_00001'],surface:lemma}));
 const v3=buildCourse({...out,learning_v3:{words,phrases_usage:[],grammar:[]}},source);
 assert.equal(v3.pack.learning_v3.words.length,12);
 assert.equal(v3.pack.words.length,1);
});
test('V3 rejects missing IPA, invalid tier, ungrounded text, duplicated item and forged example',()=>{
 const modify=(k,i,v)=>({...learningV3,[k]:learningV3[k].map((x,j)=>j===i?{...x,...v}:x)});
 for(const [data,pattern] of [
  [modify('words',0,{ipa:''}),/IPA/],
  [modify('words',0,{cefr:'D1'}),/CEFR/],
  [modify('words',0,{cue_ids:['cue_99999']}),/anchors/],
  [modify('words',0,{surface:'ell'}),/bilingual source text/],
  [modify('words',0,{example_en:'Somewhere else'}),/differs/],
  [modify('words',0,{example_zh:'伪造'}),/differs/],
  [modify('grammar',0,{school_level:'大学'}),/school level/],
  [{...learningV3,words:[...learningV3.words,{...learningV3.words[0],lemma:'HELLO'}]},/Duplicate/]
 ])assert.throws(()=>buildCourse({...out,learning_v3:data},sourceV3),pattern);
});
function memoryStore(){
 const values=new Map(),writes=[];
 return {values,writes,store:{get:async k=>values.get(k)??null,put:async(k,v)=>{writes.push(k);values.set(k,v)}}};
}
test('additive V3 enrichment compares baseline, preserves catalog fields and is idempotent',async()=>{
 const {values,writes,store}=memoryStore();
 const first=await publish(out,{http,store,now:new Date('2025-01-01T00:00:00Z')});
 const catalogBefore=JSON.parse(values.get(INDEX));
 catalogBefore.courses[0].extra_catalog_property='retained';
 values.set(INDEX,JSON.stringify(catalogBefore));
 const upgrade={...out,learning_v3:learningV3,enrichment_only:true,expected_previous_path:first.path};
 const result=await publish(upgrade,{http,store,now:new Date('2025-01-02T00:00:00Z'),publicRead:async(k,v)=>assert.equal(values.get(k),v)});
 assert.equal(result.status,'published_verified');
 assert.equal(writes.at(-1),INDEX);
 const catalogAfter=JSON.parse(values.get(INDEX));
 assert.deepEqual(catalogAfter.courses[0],{...catalogBefore.courses[0],course_path:result.path,updated_at:'2025-01-02T00:00:00.000Z'});
 for(const track of ['en','zh'])assert.equal(values.get(first.path.slice(1).replace('course.json',track+'.json')),values.get(result.path.slice(1).replace('course.json',track+'.json')));
 const writesCount=writes.length;
 assert.equal((await publish(upgrade,{http,store})).status,'already_published_verified');
 assert.equal(writes.length,writesCount);
 const shrink={...upgrade,expected_previous_path:result.path,learning_v3:{...learningV3,phrases_usage:[]}};
 await assert.rejects(publish(shrink,{http,store}),/drops an existing V3/);
 assert.equal(writes.length,writesCount);
});
test('enrichment cannot change older questions, translations, media, or track bytes, and refuses stale expected path',async()=>{
 const {values,writes,store}=memoryStore();
 const first=await publish(out,{http,store}),before=writes.length;
 const upgrade={...out,learning_v3:learningV3,enrichment_only:true,expected_previous_path:first.path};
 await assert.rejects(publish({...upgrade,quiz:out.quiz.map((q,i)=>i===0?{...q,prompt:'Changed original question'}:q)},{http,store}),/immutable/);
 await assert.rejects(publish({...upgrade,zh_by_cue:{cue_00001:'嗨'}},{http,store}),/immutable/);
 await assert.rejects(publish({...upgrade,series_id:'other-title',series_title_zh:'新系列',episode_number:1},{http,store}),/immutable/);
 await assert.rejects(publish({...upgrade,expected_previous_path:first.path.replace(/\/[a-f0-9]{20}\//,'/'+ 'f'.repeat(20)+'/')},{http,store}),/expected_previous_path/);
 const en=first.path.slice(1).replace('course.json','en.json');
 values.set(en,values.get(en)+'\n');
 await assert.rejects(publish(upgrade,{http,store}),/immutable/);
 assert.equal(writes.length,before);
});

test('private R2 readback uses the deployed data gateway and exact verified body',async()=>{
 const body='{"verified":true}',key='data/video-study/published/vs-test/0123456789abcdef0123/en.json',calls=[];
 await verifyCourseReadback(key,body,async(url,opts)=>{calls.push({url,opts});return new Response(body) },async()=>{});
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://yqxxyy.netlify.app/'+key+'?verify='+sha(body).slice(0,20));
 assert.equal(calls[0].opts.redirect,'error');
 const fail=async(status,payload)=>{let n=0;await assert.rejects(()=>verifyCourseReadback(key,body,async()=>{n++;return new Response(payload,{status})},async()=>{}),/Application R2 readback failed/);assert.equal(n,3)};
 await fail(401,'unauthorized');await fail(200,'wrong bytes');await fail(302,'redirect');
 await assert.rejects(()=>verifyCourseReadback('data/../other.json',body,async()=>{throw Error('must not request')},async()=>{}),/Invalid course readback key/);
});

