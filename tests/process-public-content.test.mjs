import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intake,PREFIX} from '../supabase/functions/content-admin-inbox/protocol.mjs';
import {envelope,READING,ANNOUNCEMENTS} from '../scripts/bootstrap-reading-catalog.mjs';
import {processPublic,applyPublic} from '../scripts/process-public-content.mjs';
const book={id:'book-1',content_kind:'book',title:'Example',title_zh:'示例',source_url:'https://u.pone.rs/example.pdf',updated_at:'2026-12-10T00:00:00.000Z',level:'',description:'',cover_url:'',owner_id:'private'};
async function setup(){
 const reading=await envelope({rows:[],shelf:[]},2),announcement=await envelope({rows:[]},1),m=new Map([[READING,reading],[ANNOUNCEMENTS,announcement]]),q=new Map(),writes=[];
 return {m,q,writes,store:{get:async k=>m.get(k)??null,put:async(k,b)=>{writes.push(k);m.set(k,b)}},inbox:{get:async k=>q.get(k)??null,create:async(k,b)=>{if(!q.has(k))q.set(k,b)}},reading:JSON.parse(reading),announcement:JSON.parse(announcement)};
}
test('book edits merge by ID and reject duplicate source; private fields never published',async()=>{
 const s=await setup(),r=await intake(s.inbox,'reading',{schemaVersion:1,authorized:true,operation:'upsert',expected_version:s.reading.version,row:book});
 assert(!JSON.stringify(r.record).includes('private'));
 assert.equal((await processPublic({...s,id:r.id,kind:'reading'})).status,'preview_verified');assert.equal(s.writes.length,0);
 const result=await processPublic({...s,id:r.id,kind:'reading',apply:true,publicRead:async(k,b)=>assert.equal(s.m.get(k),b)});
 assert.equal(result.status,'published_verified');assert.equal(s.writes.at(-1),READING);
 const current=JSON.parse(s.m.get(READING));
 assert.throws(()=>applyPublic('reading',current,{...r.record,expected_version:current.version,row:{...r.record.row,id:'book-2'}}),/Duplicate/);
 const hidden=applyPublic('reading',current,{operation:'shelf',expected_version:current.version,rows:[{id:book.id,deleted:true}]});
 assert.equal(hidden.rows.length,0);assert.equal(hidden.shelf[0].deleted,true);
});
test('announcement rejects private drafts and is backed up before released index is written',async()=>{
 const s=await setup(),row={id:'00000000-0000-4000-8000-000000000001',title:'Notice',body:'Public announcement',kind:'notice',reward_note:'',pinned:false,published:true,starts_at:null,ends_at:null,created_at:'2026-12-10T00:00:00Z'};
 const req={schemaVersion:1,authorized:true,operation:'upsert',expected_version:s.announcement.version,row};
 await assert.rejects(intake(s.inbox,'announcement',{...req,row:{...row,published:false}}),/public announcements/);
 const r=await intake(s.inbox,'announcement',req);assert.equal((await processPublic({...s,id:r.id,kind:'announcement',apply:true})).status,'published_verified');
 assert.equal(s.writes.at(-1),ANNOUNCEMENTS);
});
