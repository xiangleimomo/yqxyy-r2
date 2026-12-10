import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalogue,INDEX} from '../scripts/publish-unified-movies.mjs';
import {intake,PREFIX} from '../supabase/functions/content-admin-inbox/protocol.mjs';
import {processMovie,collectSources} from '../scripts/process-content-intake.mjs';
const film={id:'tmdb-movie-10193',category:'animated',media_type:'movie',tmdb_id:10193,title:'Toy Story 3',title_zh:'玩具总动员3',year:2010,published:true,season_number:1,episode_number:1,poster_url:'',overview:'',sort_order:0,playback_sources:[]};
function setup(){
 const v=buildCatalogue([film],{directRule:null,providers:[]}),m=new Map([[INDEX,v.body],...v.objects.map(x=>[x.key,x.body])]),q=new Map(),writes=[];
 const store={get:async k=>m.get(k)??null,put:async(k,b)=>{writes.push(k);m.set(k,b)}};
 const inbox={get:async k=>q.get(k)??null,create:async(k,b)=>{if(!q.has(k))q.set(k,b)},list:async kind=>[...q.keys()].filter(k=>k.startsWith(PREFIX+kind+'/'))};
 return {m,q,writes,store,inbox,version:JSON.parse(v.body).version};
}
test('reviewed movie receipt follows index readback, idempotent replay, preview cannot write production',async()=>{
 const s=setup(),r=await intake(s.inbox,'movie',{schemaVersion:1,operation:'upsert',expected_version:s.version,authorized:true,rows:[{...film,sort_order:2}]});
 assert.equal((await processMovie({...s,id:r.id})).status,'preview_verified');assert.equal(s.writes.length,0);
 const x=await processMovie({...s,id:r.id,apply:true,publicRead:async(k,b)=>assert.equal(s.m.get(k),b)});
 assert.equal(x.status,'published_verified');assert.equal(s.writes.at(-1),INDEX);assert.equal(JSON.parse(s.q.get(PREFIX+'receipts/'+r.id+'.json')).version,x.version);
 const n=s.writes.length;assert.deepEqual(await processMovie({...s,id:r.id,apply:true}),x);assert.equal(s.writes.length,n);
});
test('source importer verifies original tracks and only records inbox metadata, never creates course',async()=>{
 const s=setup(),record={task_id:'a'.repeat(64),course_id:'vs-bili-example',title_zh:'Example',source_url:'https://u.pone.rs/example.json',source_sha256:'b'.repeat(64),en_count:1,zh_count:0,authorized:true};
 await intake(s.inbox,'source',record);const saved=[];
 const deps={inbox:s.inbox,readExisting:async()=>null,save:async(id,r)=>saved.push(r),readSource:async()=>({manifest:{task_id:record.task_id,meta:{course_id:record.course_id,title_zh:record.title_zh}},en:[{}],zh:[]})};
 assert.equal((await collectSources(deps))[0].status,'preview_verified');assert.equal(saved.length,0);
 assert.equal((await collectSources({...deps,apply:true}))[0].status,'ready_for_commit');assert.equal(saved[0].task_id,record.task_id);assert.equal(s.writes.length,0);
});
