import {test} from 'node:test';
import assert from 'node:assert/strict';
import {submitOwnedBook,reviewBook} from '../supabase/functions/content-admin-inbox/owned-books.mjs';
import {digest,PREFIX} from '../supabase/functions/content-admin-inbox/protocol.mjs';
const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',bid='book-33333333-3333-4333-8333-333333333333',rid='44444444-4444-4444-8444-444444444444';
const book={id:bid,content_kind:'book',title:'Example',title_zh:'示例',source_url:'https://u.pone.rs/example.pdf',updated_at:'2026-12-10T00:00:00.000Z'};
const admin={id:other,app_metadata:{site_admin:true}};
async function fixture({published=false,allow=true,owner=null,race=false,failOnce=false}={}){
 const data={rows:published?[book]:[],shelf:[]},index={schemaVersion:2,version:await digest(JSON.stringify(data)),data},q=new Map();let writes=0,record={id:rid,book_id:bid,kind:'delete',changes:{},status:'pending',publication_request_id:null,created_at:'2026-12-10T00:00:00.000Z'};
 const store={get:async k=>q.get(k)??null,create:async(k,v)=>{if(failOnce){failOnce=false;throw Error('offline')}if(!q.has(k)){q.set(k,v);writes++}}};
 const env=n=>n==='SUPABASE_URL'?'https://db.example.test':n==='SUPABASE_SERVICE_ROLE_KEY'?'server-secret':'public';
 const fetcher=async(u,init={})=>{
  const url=new URL(u);if(url.pathname.endsWith('/reading/v2/index.json'))return Response.json(index);
  if(url.pathname.endsWith('/rpc/book_portal'))return Response.json({can_upload:allow,nickname:'Parent'});
  if(url.pathname.endsWith('/book_ownership')){
   assert.equal(init.headers.apikey,'server-secret');if(init.method==='POST'){if(!owner)owner=JSON.parse(init.body).user_id;return new Response(null,{status:201})}return Response.json(owner?[{user_id:owner}]:[]);
  }
  if(url.pathname.endsWith('/book_change_requests')){
   if(init.method==='PATCH'){
    if(race||url.searchParams.get('publication_request_id')==='is.null'&&record.publication_request_id)return Response.json([]);
    record={...record,...JSON.parse(init.body)};return Response.json([record]);
   }
   return Response.json([record]);
  }
  throw Error('Unexpected dependency '+url.pathname);
 };
 return {env,fetcher,store,q,index,writes:()=>writes,record:()=>record};
}
test('parent upload reserves private ownership, verifies role, keeps identifiers out of R2',async()=>{
 const s=await fixture(),args={...s,user:{id:uid},authorization:'Bearer parent',request:{authorized:true,expected_version:s.index.version,row:{...book,owner_id:uid,uploader_nickname:'forged'}}};
 const r=await submitOwnedBook(args);assert.equal(r.status,'queued');assert.equal(s.writes(),1);
 const raw=[...s.q.values()][0];assert(!raw.includes(uid));assert(!raw.includes('forged'));assert(raw.includes('Parent'));
 assert.equal((await submitOwnedBook(args)).request_id,r.request_id);assert.equal(s.writes(),1);
 const denied=await fixture({allow:false});await assert.rejects(submitOwnedBook({...args,...denied}),/上传权限/);assert.equal(denied.writes(),0);
 const conflict=await fixture({owner:other});await assert.rejects(submitOwnedBook({...args,...conflict}),/归属冲突/);assert.equal(conflict.writes(),0);
});
test('review cannot stage before private claim and can recover a failed queue write',async()=>{
 const race=await fixture({published:true,race:true});await assert.rejects(reviewBook({...race,user:admin,request:{request_id:rid,approve:true}}),/未登记/);assert.equal(race.writes(),0);
 const s=await fixture({published:true,failOnce:true});const args={...s,user:admin,request:{request_id:rid,approve:true}};
 await assert.rejects(reviewBook(args),/offline/);const ref=s.record().publication_request_id;assert(ref);assert.equal(s.writes(),0);
 const queued=await reviewBook({...args,request:{request_id:rid,finalize:true}});assert.equal(queued.request_id,ref);assert.equal(s.writes(),1);assert.equal(s.record().status,'pending');
 s.q.set(PREFIX+'receipts/'+ref+'.json',JSON.stringify({status:'published_verified',kind:'reading',request_id:ref}));
 assert.equal((await reviewBook({...args,request:{request_id:rid,finalize:true}})).status,'approved');
 assert.equal(s.record().status,'approved');
});
test('review denial does not enqueue public content, non-admin cannot review',async()=>{
 const s=await fixture({published:true});await assert.rejects(reviewBook({...s,user:{id:uid},request:{request_id:rid,approve:true}}),/Invalid admin/);
 assert.equal((await reviewBook({...s,user:admin,request:{request_id:rid,approve:false}})).status,'rejected');assert.equal(s.writes(),0);
});
