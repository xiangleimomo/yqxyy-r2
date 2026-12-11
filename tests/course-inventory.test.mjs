import test from 'node:test';
import assert from 'node:assert/strict';
import {inventory,selectCourse,pendingPaths} from '../automation/video-study/course-inventory.mjs';
const make=(n,extra={})=>{const out={schemaVersion:1,authorized:true,reviewStatus:'approved',course_id:'vs-film-'+n,task_id:n.toString(16).padStart(64,'0'),source_url:'https://u.pone.rs/source.json',source_sha256:'a'.repeat(64),...extra};return {path:'automation/video-study/outbox/'+out.task_id+'.json',out}};
test('distinguish missing course, absent film, published index, offline and conflicts',()=>{
 const a=make(1),b=make(2,{movie_resource_id:'tmdb-movie-22'}),c=make(3),d=make(4),e=make(5),f=make(6,{authorized:false}),g=make(7,{movie_resource_id:'tmdb-movie-1'});
 const catalog={schemaVersion:1,courses:[{id:c.out.course_id,task_id:c.out.task_id,status:'published'},{id:d.out.course_id,task_id:d.out.task_id,status:'offline'},{id:e.out.course_id,task_id:'f'.repeat(64),status:'published'}]};
 const movie={schemaVersion:2,rows:[{id:'tmdb-movie-1',published:true,media_type:'movie'}]};
 assert.deepEqual(inventory([a,b,c,d,e,f,g],catalog,movie).map(x=>x.status),['pending_publication','blocked_movie_not_in_r2','published_indexed','offline_preserved','published_identity_conflict','invalid_or_unapproved','pending_publication']);
 assert.equal(inventory([a,a],catalog,movie)[0].status,'duplicate_outbox_identity');
 assert.throws(()=>inventory([a],catalog,{}),/invalid/);
});
test('course retry must resolve exactly one approved canonical outbox',()=>{
 const a=make(1),b=make(2);assert.deepEqual(selectCourse([a,b],a.out.course_id),[a.path]);assert.throws(()=>selectCourse([a,a],a.out.course_id),/exactly one/);assert.throws(()=>selectCourse([],a.out.course_id),/found 0/);assert.throws(()=>selectCourse([make(1,{authorized:false})],a.out.course_id),/not authorized/);
});

test('recovery chooses only missing approved entries and rotates batches without reactivating offline rows',()=>{
 const rows=Array.from({length:25},(_,n)=>({...make(n+1).out,path:make(n+1).path,status:'pending_publication'}));
 rows.push({...make(26).out,path:make(26).path,status:'offline_preserved'}, {...make(27).out,path:make(27).path,status:'published_indexed'}, {...make(28).out,path:make(28).path,status:'blocked_movie_not_in_r2'});
 const batches=[0,1,2].flatMap(rotation=>pendingPaths(rows,{limit:12,rotation}));
 assert.equal(batches.length,25);assert.equal(new Set(batches).size,25);assert(!batches.includes(make(26).path));assert(!batches.includes(make(27).path));assert(!batches.includes(make(28).path));
 assert.deepEqual(pendingPaths([],{}),[]);
});

test('automatic recovery recognizes a V2 package without a remote manifest or admin task',async()=>{
 const {sourceTask,makeManifest,sha}=await import('../supabase/functions/video-study-source/protocol.mjs');
 const task=sourceTask({authorized:true,course_id:'vs-bili-bv1234567890-p1',title_zh:'Fixture',title_en:'',category:'英语学习',cefr_hint:'A1',cover_url:'',duration_seconds:1,video:{type:'bilibili',url:'https://www.bilibili.com/video/BV1234567890/?p=1'},en:[{start_ms:0,end_ms:900,text:'Hello'}]});
 const manifest=makeManifest(task,{en:'https://u.pone.rs/eng.json'}),out={schemaVersion:2,authorized:true,reviewStatus:'approved',course_id:task.meta.course_id,task_id:task.task_id,source_manifest:manifest,source_sha256:sha(JSON.stringify(manifest)),catalog_metadata:{featured:false,sort_order:0}};
 const path='automation/video-study/outbox/'+task.task_id+'.json',items=[{path,out}];
 const rows=inventory(items,{schemaVersion:1,courses:[]},{schemaVersion:2,rows:[]});
 assert.equal(rows[0].status,'pending_publication');assert.deepEqual(pendingPaths(rows),[path]);assert.deepEqual(selectCourse(items,out.course_id),[path]);
 assert.equal(inventory([{path,out:{...out,source_sha256:'0'.repeat(64)}}],{schemaVersion:1,courses:[]},{schemaVersion:2,rows:[]})[0].status,'invalid_or_unapproved');
});

test('direct V2 movie without playback URL or duplicate top-level movie ID is recognized for recovery',async()=>{
 const {sourceTask,makeManifest,sha}=await import('../supabase/functions/video-study-source/protocol.mjs');
 const id='tmdb-movie-269149',course='vs-film-tmdb269149-ep01';
 const task=sourceTask({authorized:true,course_id:course,title_zh:'Fixture',title_en:'',category:'影视片段',cefr_hint:'A1',cover_url:'',duration_seconds:1,video:{type:'movie',movie_resource_id:id},en:[{start_ms:0,end_ms:900,text:'Hello'}]});
 const manifest=makeManifest(task,{en:'https://u.pone.rs/eng.json'}),out={schemaVersion:2,authorized:true,reviewStatus:'approved',course_id:course,task_id:task.task_id,source_manifest:manifest,source_sha256:sha(JSON.stringify(manifest)),catalog_metadata:{featured:false,sort_order:0},series_id:'film-tmdb269149',episode_number:1,segment_start_ms:0,segment_end_ms:1000};
 const items=[{path:'automation/video-study/outbox/'+task.task_id+'.json',out}],catalog={schemaVersion:1,courses:[]};
 assert.equal(inventory(items,catalog,{schemaVersion:2,rows:[]})[0].status,'blocked_movie_not_in_r2');
 const movies={schemaVersion:2,rows:[{id,media_type:'movie',published:true}]};
 const rows=inventory(items,catalog,movies);assert.equal(rows[0].status,'pending_publication');assert.equal(rows[0].movie_resource_id,id);
 assert.equal(inventory(items,{schemaVersion:1,courses:[{id:course,task_id:task.task_id,status:'published',movie_resource_id:id}]},movies)[0].status,'published_indexed');
});

test('recovery retries enrichment only against its pinned existing catalog revision',()=>{
 const courseId='vs-v3-test',task='f'.repeat(64),previous='/data/video-study/published/'+courseId+'/'+ 'a'.repeat(20)+'/course.json';
 const row={id:courseId,task_id:task,status:'published',course_path:previous};
 const out={schemaVersion:1,authorized:true,reviewStatus:'approved',task_id:task,source_sha256:'d'.repeat(64),source_url:'https://u.pone.rs/manifest.json',course_id:courseId,enrichment_only:true,expected_previous_path:previous};
 const [{status}]=inventory([{path:'automation/video-study/outbox/'+task+'.json',out}],{schemaVersion:1,courses:[row]},{schemaVersion:2,rows:[]});
 assert.equal(status,'pending_publication');
 const [{status:stale}]=inventory([{path:'automation/video-study/outbox/'+task+'.json',out}],{schemaVersion:1,courses:[{...row,course_path:previous.replace('a'.repeat(20),'b'.repeat(20))}]},{schemaVersion:2,rows:[]});
 assert.equal(stale,'published_indexed');
 const [{status:missing}]=inventory([{path:'automation/video-study/outbox/'+task+'.json',out}],{schemaVersion:1,courses:[]},{schemaVersion:2,rows:[]});
 assert.equal(missing,'enrichment_missing_existing_course');
});
