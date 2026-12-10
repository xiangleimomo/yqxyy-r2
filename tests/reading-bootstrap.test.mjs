import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrap,mergeLegacyReading,envelope,READING,ANNOUNCEMENTS} from '../scripts/bootstrap-reading-catalog.mjs';
import {digest} from '../supabase/functions/content-admin-inbox/protocol.mjs';
const book={id:'book-1',content_kind:'book',title:'A book',source_url:'https://u.pone.rs/example.pdf'},mag={...book,id:'magazine-1',content_kind:'magazine'};
const snapshot=async(group,data)=>JSON.stringify({schemaVersion:1,group,version:await digest(JSON.stringify(data)),data});
const shelf=[{id:'hidden-book',deleted:true,sort_order:1},{id:'book-1',deleted:false,sort_order:2}];
test('bootstrap merges legacy public shelves and preserves tombstones with no account metadata',async()=>{
 const a=await snapshot('books',{rows:[book],shelf}),b=await snapshot('magazines',{rows:[mag],shelf});
 const m=new Map([['data/public-catalog/v1/books.json',a],['data/public-catalog/v1/magazines.json',b]]),writes=[];
 const store={get:async k=>m.get(k)??null,put:async(k,v)=>{writes.push(k);m.set(k,v)}};
 const args={store,expected:{books:1,magazines:1,shelf:2},publicRead:async(k,v)=>assert.equal(m.get(k),v)};
 assert.equal((await bootstrap(args)).status,'verified');assert.deepEqual(writes,[READING,ANNOUNCEMENTS]);
 assert.deepEqual(JSON.parse(m.get(READING)).data.shelf,shelf.slice().sort((a,b)=>a.id.localeCompare(b.id)));
 await bootstrap(args);assert.equal(writes.length,2);
 await assert.rejects(bootstrap({...args,announcementCount:1}),/Existing announcements/);
 m.set(READING,'changed');await assert.rejects(bootstrap(args),/differs/);
});
test('no owner IDs, hidden book rows or inconsistent shelf states in migrated public content',async()=>{
 const a=await snapshot('books',{rows:[{...book,owner_id:'private'}],shelf}),b=await snapshot('magazines',{rows:[mag],shelf});
 await assert.rejects(mergeLegacyReading(a,b),/Invalid public book/);
 await assert.rejects(mergeLegacyReading(await snapshot('books',{rows:[{...book,id:'hidden-book'}],shelf}),b),/Hidden resource/);
 await assert.rejects(mergeLegacyReading(await snapshot('books',{rows:[book],shelf:[{...shelf[0],deleted:false},shelf[1]]}),b),/disagree/);
});
