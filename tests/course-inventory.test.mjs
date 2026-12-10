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
