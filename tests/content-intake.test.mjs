import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intake,movieRequest,sourceRecord,PREFIX} from '../supabase/functions/content-admin-inbox/protocol.mjs';
import {makeHandler} from '../supabase/functions/content-admin-inbox/handler.mjs';
const movie={schemaVersion:1,authorized:true,operation:'upsert',expected_version:'a'.repeat(64),rows:[{id:'tmdb-movie-10193',category:'animated',media_type:'movie',tmdb_id:10193,title:'Toy Story 3',title_zh:'玩具总动员3',year:2010,season_number:1,episode_number:1,published:true,playback_sources:[],created_by:'private-user'}]};
const task={task_id:'b'.repeat(64),course_id:'vs-bili-example',title_zh:'Example',source_url:'https://u.pone.rs/example.json',source_sha256:'c'.repeat(64),en_count:1,zh_count:0,authorized:true,created_by:'private-user'};
const fixture=()=>{const m=new Map();return {m,store:{get:async k=>m.get(k)??null,create:async(k,v)=>{if(!m.has(k))m.set(k,v)}}}};
test('admin submissions are canonical, idempotent and omit user data',async()=>{
 const {m,store}=fixture(),a=await intake(store,'movie',movie),b=await intake(store,'movie',movie);
 assert.equal(a.id,b.id);assert.equal(m.size,1);assert.equal(b.already_exists,true);assert(!JSON.stringify(a.record).includes('private-user'));
 assert.throws(()=>movieRequest({...movie,rows:[...movie.rows,...movie.rows]}),/Duplicate/);
 assert.throws(()=>movieRequest({...movie,authorized:false}),/authorized/);
});
test('source intake records only verified Pone manifest metadata, not private user data',async()=>{
 const {m,store}=fixture(),a=await intake(store,'source',task);
 assert.equal(a.id,task.task_id);assert.equal(m.size,1);assert(!JSON.stringify(a.record).includes('private-user'));
 assert.throws(()=>sourceRecord({...task,source_url:'https://example.org/x'}),/Invalid/);
});
test('unauthenticated and non-admin requests cannot stage any content',async()=>{
 const {m,store}=fixture(),h=makeHandler({env:()=> 'https://example.org',store,fetcher:async()=>Response.json({app_metadata:{site_admin:false}})});
 const req=(auth)=>new Request('https://example.org',{method:'POST',headers:auth?{authorization:'Bearer test'}:{},body:JSON.stringify({action:'submit_movie',request:movie})});
 assert.equal((await h(req(false))).status,401);assert.equal((await h(req(true))).status,403);assert.equal(m.size,0);
});
test('verified admin stages only a request, never directly publishes a movie catalogue',async()=>{
 const {m,store}=fixture(),h=makeHandler({env:()=> 'https://example.org',store,fetcher:async()=>Response.json({app_metadata:{site_admin:true}})});
 const r=await h(new Request('https://example.org',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({action:'submit_movie',request:movie})}));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.status,'queued');assert.equal(m.size,1);assert([...m.keys()][0].startsWith(PREFIX+'movie/'));
});

test('BV intake authenticates, verifies original Pone bytes and uses canonical source ID without database writes',async()=>{
 const {m,store}=fixture(),blobs=new Map(),calls=[];
 const payload={authorized:true,course_id:'vs-bili-bv1234567890-p1',title_zh:'示例',title_en:'Sample',category:'英语学习',cefr_hint:'A2',cover_url:'',duration_seconds:2,video:{type:'bilibili',url:'https://www.bilibili.com/video/BV1234567890/?p=1'},en:[{start_ms:0,end_ms:1000,text:'Hello'}],zh:[]};
 const fetcher=async(u,init={})=>{calls.push(String(u));if(String(u).endsWith('/auth/v1/user'))return Response.json({app_metadata:{site_admin:true}});if(u==='https://pone.rs/upload'){const f=init.body.get('files[]'),url='https://u.pone.rs/f'+(blobs.size+1)+'.json';blobs.set(url,await f.text());return Response.json({success:true,files:[{url}]})}if(blobs.has(u))return new Response(blobs.get(u));throw Error('Unexpected network dependency')};
 const h=makeHandler({env:()=> 'https://example.org',store,fetcher}),req=(p)=>new Request('https://example.org',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({action:'submit_source',payload:p})});
 const r=await h(req(payload));assert.equal(r.status,200);assert.equal((await r.json()).status,'queued');assert.equal(m.size,1);assert.equal(blobs.size,2);
 const again=await h(req(payload));assert.equal((await again.json()).already_exists,true);assert.equal(blobs.size,2);
 assert.equal((await h(req({...payload,course_id:'vs-random'}))).status,400);assert(!calls.some(x=>x.includes('/rest/v1/')));
});
