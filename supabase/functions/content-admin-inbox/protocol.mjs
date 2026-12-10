// Public-content intake only; never accepts personal data or arbitrary R2 keys.
export const PREFIX='data/content-intake/v1/';
export const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const isPone=x=>typeof x==='string'&&/^https:\/\/u\.pone\.rs\/[A-Za-z0-9_-]+\.(?:json|txt)$/.test(x);
const isCourse=x=>typeof x==='string'&&/^vs-[a-z0-9_-]{1,97}$/.test(x);
const enc=new TextEncoder();
export async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('')}
export function sourceRecord(r){
 if(!r||r.authorized!==true||!isHash(r.task_id)||!isHash(r.source_sha256)||!isCourse(r.course_id)||!isPone(r.source_url)||typeof r.title_zh!=='string'||!r.title_zh.trim()||r.title_zh.length>180||!Number.isSafeInteger(r.en_count)||r.en_count<1||r.en_count>20000||!Number.isSafeInteger(r.zh_count)||r.zh_count<0||r.zh_count>20000)throw Error('Invalid authorized source task');
 return {schemaVersion:1,task_id:r.task_id,course_id:r.course_id,title_zh:r.title_zh,source_url:r.source_url,source_sha256:r.source_sha256,en_count:r.en_count,zh_count:r.zh_count,authorized:true};
}
const movieFields=['id','category','media_type','tmdb_id','title','title_zh','year','poster_url','overview','season_number','episode_number','published','sort_order'];
function https(raw){if(typeof raw!=='string'||raw.length>4096||/\s/.test(raw))throw Error('Invalid public URL');const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS public URL required');return raw}
export function movieRequest(r){
 if(!r||r.schemaVersion!==1||r.authorized!==true||r.operation!=='upsert'||!isHash(r.expected_version)||!Array.isArray(r.rows)||r.rows.length<1||r.rows.length>200)throw Error('Invalid authorized public movie edit');
 const seen=new Set();
 const rows=r.rows.map(x=>{
  if(!x||!['animated','kids','documentary','animation'].includes(x.category)||!['movie','tv'].includes(x.media_type)||!Number.isSafeInteger(x.tmdb_id)||x.tmdb_id<1||x.published!==true||!Number.isSafeInteger(x.season_number)||x.season_number<1||!Number.isSafeInteger(x.episode_number)||x.episode_number<1)throw Error('Invalid movie identity');
  const id=x.media_type==='movie'?'tmdb-movie-'+x.tmdb_id:'tmdb-tv-'+x.tmdb_id+'-s'+x.season_number+'-e'+x.episode_number;
  if(x.id!==id||seen.has(id)||(x.media_type==='movie'&&(x.season_number!==1||x.episode_number!==1)))throw Error('Duplicate or noncanonical movie ID');seen.add(id);
  if(typeof x.title!=='string'||!x.title.trim()||x.title.length>220||typeof x.title_zh!=='string'||x.title_zh.length>220||!Array.isArray(x.playback_sources)||x.playback_sources.length>20)throw Error('Invalid movie metadata');
  const row=Object.fromEntries(movieFields.map(k=>[k,x[k]]));
  row.poster_url=x.poster_url?https(x.poster_url):'';
  row.overview=String(x.overview||'').slice(0,8000);
  row.year=x.year==null?null:Number(x.year);if(row.year!==null&&(!Number.isSafeInteger(row.year)||row.year<1880||row.year>2100))throw Error('Invalid release year');
  row.sort_order=Number.isSafeInteger(x.sort_order)?x.sort_order:0;
  row.playback_sources=x.playback_sources.map(s=>{
   if(!s||!['auto','direct','embed'].includes(s.kind)||typeof s.label!=='string'||!s.label.trim()||s.label.length>160)throw Error('Invalid public playback source');
   return {kind:s.kind,label:s.label,url:https(s.url),...(s.sourcePage?{sourcePage:https(s.sourcePage)}:{})};
  });return row;
 });
 return {schemaVersion:1,authorized:true,operation:'upsert',expected_version:r.expected_version,rows};
}
export async function intake(store,kind,value){
 if(!['movie','source'].includes(kind))throw Error('Unknown intake kind');
 const normalized=kind==='movie'?movieRequest(value):sourceRecord(value),body=JSON.stringify(normalized);
 if(enc.encode(body).length>512*1024)throw Error('Intake metadata too large');
 const id=kind==='source'?normalized.task_id:await digest(body),key=PREFIX+kind+'/'+id+'.json';
 const prior=await store.get(key);
 if(prior!==null){
  // A repeated source task may have a different Pone URL due to simultaneous upload.
  // Retain the first verified immutable record instead of replacing it.
  const existing=JSON.parse(prior);
  if(kind==='source'){sourceRecord(existing);if(existing.task_id!==id||existing.course_id!==normalized.course_id)throw Error('Source task identity conflict');}
  else if(prior!==body)throw Error('Movie edit identity conflict');
  return {id,key,record:existing,already_exists:true,status:'queued'};
 }
 await store.create(key,body);
 const saved=await store.get(key);
 if(saved===null)throw Error('Intake readback failed');
 const record=JSON.parse(saved);
 if(kind==='movie'&&saved!==body)throw Error('Movie intake readback mismatch');
 if(kind==='source'){sourceRecord(record);if(record.task_id!==id||record.course_id!==normalized.course_id)throw Error('Source intake readback mismatch')}
 return {id,key,record,already_exists:saved!==body,status:'queued'};
}
