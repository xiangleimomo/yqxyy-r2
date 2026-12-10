// One-time, explicitly checked migration from already-public R2 v1 shelf
// snapshots. No user IDs, raw private book rows or hidden drafts are exported.
import {pathToFileURL} from 'node:url';
import {makeR2} from '../automation/littlefox-daily/core.mjs';
import {digest} from '../supabase/functions/content-admin-inbox/protocol.mjs';
export const READING='data/reading/v2/index.json',ANNOUNCEMENTS='data/announcements/v1/index.json';
const path=g=>'data/public-catalog/v1/'+g+'.json';
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,100}$/.test(id);
const fields=['id','content_kind','title','title_zh','level','description','source_url','cover_url','updated_at','uploader_nickname','audio_url','video_url'];
export function validateReading(data){
 if(!data||!Array.isArray(data.rows)||!Array.isArray(data.shelf))throw Error('Invalid reading index');
 const seen=new Set(),states=new Set();
 for(const r of data.rows){
  if(!validId(r.id)||seen.has(r.id)||!['book','magazine'].includes(r.content_kind)||typeof r.title!=='string'||!/^https:\/\/u\.pone\.rs\/[A-Za-z0-9]+\.pdf$/.test(r.source_url||'')||Object.keys(r).some(k=>!fields.includes(k)))throw Error('Invalid public book '+r.id);
  seen.add(r.id);
 }
 for(const s of data.shelf){
  if(!validId(s.id)||states.has(s.id)||typeof s.deleted!=='boolean'||!Number.isSafeInteger(s.sort_order)||Object.keys(s).some(k=>!['id','deleted','sort_order'].includes(k)))throw Error('Invalid public shelf state');
  states.add(s.id);
 }
 return data;
}
export async function envelope(data,schemaVersion){return JSON.stringify({schemaVersion,version:await digest(JSON.stringify(data)),data})}
export async function decode(raw,schemaVersion){
 if(raw===null)throw Error('Missing R2 content index');
 const v=JSON.parse(raw);if(v.schemaVersion!==schemaVersion||await digest(JSON.stringify(v.data))!==v.version)throw Error('R2 content index hash mismatch');return v;
}
export async function mergeLegacyReading(books,magazines){
 const rows=[],states=new Map();
 for(const [group,raw] of [['books',books],['magazines',magazines]]){
  const v=await decode(raw,1);
  if(v.group!==group)throw Error('Wrong source group');
  validateReading(v.data);
  for(const r of v.data.rows){if(r.content_kind!==(group==='books'?'book':'magazine'))throw Error('Wrong book category');rows.push(r)}
  for(const s of v.data.shelf){const old=states.get(s.id);if(old&&JSON.stringify(old)!==JSON.stringify(s))throw Error('Legacy shelf snapshots disagree; refusing migration');states.set(s.id,s)}
 }
 const data=validateReading({rows:rows.sort((a,b)=>a.id.localeCompare(b.id)),shelf:[...states.values()].sort((a,b)=>a.id.localeCompare(b.id))});
 if(data.rows.some(r=>states.get(r.id)?.deleted))throw Error('Hidden resource leaked into public source');
 return data;
}
export async function bootstrap({store,publicRead,expected={books:25,magazines:1,shelf:30},announcementCount=0}){
 const data=await mergeLegacyReading(await store.get(path('books')),await store.get(path('magazines')));
 const counts={books:data.rows.filter(r=>r.content_kind==='book').length,magazines:data.rows.filter(r=>r.content_kind==='magazine').length,shelf:data.shelf.length};
 if(Object.keys(expected).some(k=>counts[k]!==expected[k]))throw Error('Legacy R2 source counts do not match migration census: '+JSON.stringify(counts));
 const outputs=[[READING,await envelope(data,2)]];
 if(announcementCount!==0)throw Error('Existing announcements need separate migration; refusing empty replacement');
 outputs.push([ANNOUNCEMENTS,await envelope({rows:[]},1)]);
 for(const [key,body] of outputs){
  const prior=await store.get(key);
  if(prior!==null&&prior!==body)throw Error('Existing R2-native catalogue differs; do not overwrite '+key);
  if(prior===null)await store.put(key,body);
  if(await store.get(key)!==body)throw Error('Signed R2 readback mismatch '+key);
  if(publicRead)await publicRead(key,body);
 }
 return {status:'verified',...counts,hidden:data.shelf.filter(s=>s.deleted).length,announcements:0};
}
async function main(){
 const store=await makeR2(process.env,fetch);
 // The database census was explicitly taken during maintenance: 25 public
 // books, 1 magazine, 30 shelf states, zero announcements. Recheck source
 // count through public endpoint before creating the empty announcements index.
 const {publicConfig}=await import('./sync-movie-library-r2.mjs'),auth=await publicConfig();
 const u=new URL('/rest/v1/site_announcements',auth.url);u.searchParams.set('select','id');u.searchParams.set('limit','1');
 const r=await fetch(u,{headers:{apikey:auth.key,Prefer:'count=exact'},signal:AbortSignal.timeout(15000)});
 const count=Number((r.headers.get('content-range')||'').match(/\/(\d+)$/)?.[1]);if(!r.ok||!Number.isSafeInteger(count))throw Error('Announcement census unavailable');
 const publicRead=async(key,body)=>{
  for(let i=0;i<3;i++){try{const res=await fetch('https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/'+key+'?verify='+await digest(body),{cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});if(res.ok&&await res.text()===body)return}catch{}}
  throw Error('Public readback mismatch '+key);
 };
 console.log('READING_BOOTSTRAP '+JSON.stringify(await bootstrap({store,publicRead,announcementCount:count})));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
