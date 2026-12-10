import {PREFIX,digest,isHash,publicRequest} from '../supabase/functions/content-admin-inbox/protocol.mjs';
import {READING,ANNOUNCEMENTS,validateReading,envelope,decode} from './bootstrap-reading-catalog.mjs';
const normalize=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function applyPublic(kind,current,request){
 if(current.version!==request.expected_version)throw Error('Stale public catalogue; reload before editing');
 const data=structuredClone(current.data);
 if(kind==='reading'){
  validateReading(data);
  if(['upsert','create'].includes(request.operation)){
   const row=request.row,old=data.rows.find(x=>x.id===row.id);
   if(request.operation==='create'&&old)throw Error('Book ID already published');
   if(old&&old.content_kind!==row.content_kind)throw Error('Cannot change book identity/category');
   if(data.shelf.some(x=>x.id===row.id&&x.deleted))throw Error('Hidden resource requires explicit restoration');
   if(data.rows.some(x=>x.id!==row.id&&x.content_kind===row.content_kind&&(x.source_url===row.source_url||normalize(x.title)===normalize(row.title)||normalize(row.title_zh)&&normalize(x.title_zh)===normalize(row.title_zh))))throw Error('Duplicate book identity or source');
   const next={...old,...row};data.rows=data.rows.filter(x=>x.id!==row.id);data.rows.push(next);
  }else if(request.operation==='shelf'){
   for(const x of request.rows){
    const old=data.shelf.find(y=>y.id===x.id)||{id:x.id,deleted:false,sort_order:2147483647};
    if(old.deleted&&x.deleted===false)throw Error('Explicit hidden book restoration requires reviewed migration');
    data.shelf=data.shelf.filter(y=>y.id!==x.id);data.shelf.push({...old,...x});
    if(x.deleted===true)data.rows=data.rows.filter(y=>y.id!==x.id);
   }
  }else throw Error('Invalid reading operation');
  data.rows.sort((a,b)=>a.id.localeCompare(b.id));data.shelf.sort((a,b)=>a.id.localeCompare(b.id));return validateReading(data);
 }
 if(kind!=='announcement'||!Array.isArray(data.rows))throw Error('Invalid announcement index');
 if(request.operation==='upsert'){
  const old=data.rows.find(x=>x.id===request.row.id);
  data.rows=data.rows.filter(x=>x.id!==request.row.id);data.rows.push({...request.row,created_at:old?.created_at||request.row.created_at});
 }else if(request.operation==='unpublish'){
  if(!data.rows.some(x=>x.id===request.id))throw Error('Announcement not found');
  data.rows=data.rows.filter(x=>x.id!==request.id);
 }else throw Error('Invalid announcement operation');
 data.rows.sort((a,b)=>a.id.localeCompare(b.id));return data;
}
export async function processPublic({store,inbox,id,kind,apply=false,publicRead}){
 if(!isHash(id)||!['reading','announcement'].includes(kind))throw Error('Invalid request identity');
 const raw=await inbox.get(PREFIX+kind+'/'+id+'.json');if(raw===null||await digest(raw)!==id)throw Error('Public request hash mismatch');
 const request=publicRequest(kind,JSON.parse(raw));if(JSON.stringify(request)!==raw)throw Error('Noncanonical request');
 const receiptKey=PREFIX+'receipts/'+id+'.json',prior=await inbox.get(receiptKey);
 if(prior!==null){const r=JSON.parse(prior);if(r.request_id!==id||r.kind!==kind||r.status!=='published_verified')throw Error('Invalid receipt');return r}
 const path=kind==='reading'?READING:ANNOUNCEMENTS,schema=kind==='reading'?2:1,before=await store.get(path),current=await decode(before,schema);
 const next=applyPublic(kind,current,request),body=await envelope(next,schema),version=JSON.parse(body).version;
 const receipt={status:'published_verified',request_id:id,kind,version,total:next.rows.length};
 if(!apply)return {...receipt,status:'preview_verified'};
 if(before!==body){
  const backup=path.replace('index.json','backups/'+await digest(before)+'.json');
  if(await store.get(backup)===null)await store.put(backup,before);
  if(await store.get(backup)!==before||await store.get(path)!==before)throw Error('Backup mismatch or concurrent edit');
  await store.put(path,body);
 }
 if(await store.get(path)!==body)throw Error('Signed public catalogue readback mismatch');
 if(publicRead)await publicRead(path,body);
 await inbox.create(receiptKey,JSON.stringify(receipt));if(await inbox.get(receiptKey)!==JSON.stringify(receipt))throw Error('Public receipt mismatch');
 return receipt;
}
