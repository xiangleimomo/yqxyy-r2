// R2-native administrative content mutation. No database client or DB fallback.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {buildCatalogue,publishCatalogue,INDEX} from './publish-unified-movies.mjs';
import {makeR2} from '../automation/littlefox-daily/core.mjs';
import {movieRequest} from '../supabase/functions/content-admin-inbox/protocol.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const pathRE=/^\/data\/movie-library\/v2\/objects\/([a-f0-9]{64})\.json$/;
const fields=['id','category','media_type','tmdb_id','title','title_zh','year','poster_url','overview','season_number','episode_number','published','sort_order','playback_sources'];
const identity=r=>r.media_type==='movie'?'movie:'+r.tmdb_id:['tv',r.tmdb_id,r.season_number,r.episode_number].join(':');
function url(raw){if(typeof raw!=='string'||raw.length>4096||/\s/.test(raw))throw Error('Invalid URL');const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS URL required');return raw}
export function normalizeRow(r){
 if(!r||!['animated','kids','documentary','animation'].includes(r.category)||!['movie','tv'].includes(r.media_type)||!Number.isSafeInteger(r.tmdb_id)||r.tmdb_id<1||r.published!==true)throw Error('Invalid published film/TV row');
 if(!Number.isSafeInteger(r.season_number)||!Number.isSafeInteger(r.episode_number)||r.season_number<1||r.episode_number<1)throw Error('Invalid season or episode');
 const expected=r.media_type==='movie'?'tmdb-movie-'+r.tmdb_id:'tmdb-tv-'+r.tmdb_id+'-s'+r.season_number+'-e'+r.episode_number;
 if(r.id!==expected||r.media_type==='movie'&&(r.season_number!==1||r.episode_number!==1))throw Error('Noncanonical resource ID');
 if(typeof r.title!=='string'||!r.title.trim()||r.title.length>220||typeof r.title_zh!=='string'||r.title_zh.length>220||!Array.isArray(r.playback_sources)||r.playback_sources.length>20)throw Error('Invalid title or playback sources');
 const out=Object.fromEntries(fields.map(k=>[k,r[k]]));
 out.poster_url=r.poster_url?url(r.poster_url):'';
 out.overview=String(r.overview||'').slice(0,8000);
 out.sort_order=Number.isSafeInteger(r.sort_order)?r.sort_order:0;
 out.year=r.year==null?null:Number(r.year);
 if(out.year!==null&&(!Number.isSafeInteger(out.year)||out.year<1880||out.year>2100))throw Error('Invalid release year');
 out.playback_sources=r.playback_sources.map(s=>{
  if(!s||!['auto','direct','embed'].includes(s.kind)||typeof s.label!=='string'||!s.label.trim()||s.label.length>160)throw Error('Invalid playback source');
  return {kind:s.kind,label:s.label,url:url(s.url),...(s.sourcePage?{sourcePage:url(s.sourcePage)}:{})};
 });
 return out;
}
export async function loadReleased(store){
 const raw=await store.get(INDEX);if(raw===null)throw Error('R2 canonical index missing');
 const v=JSON.parse(raw);if(v.schemaVersion!==2||!/^[a-f0-9]{64}$/.test(v.version||'')||!Array.isArray(v.rows)||!Array.isArray(v.shows)||!Number.isSafeInteger(v.total))throw Error('Invalid R2 index');
 const {schemaVersion,version,...data}=v;if(digest(JSON.stringify(data))!==version)throw Error('R2 index digest mismatch');
 const paths=[...new Set([v.movie_detail_path,...v.shows.map(s=>s.detail_path)])];
 const rows=[];
 for(const path of paths){const m=pathRE.exec(path);if(!m)throw Error('Invalid detail path');const body=await store.get(path.slice(1));if(body===null||digest(body)!==m[1])throw Error('R2 detail digest mismatch');const obj=JSON.parse(body);if(obj.schemaVersion!==2||!Array.isArray(obj.rows))throw Error('Invalid detail object');rows.push(...obj.rows)}
 if(rows.length!==v.total)throw Error('R2 row count mismatch');
 const reconstructed=buildCatalogue(rows,v.playback);if(reconstructed.body!==raw)throw Error('Canonical index and details inconsistent');
 return {raw,index:v,rows,config:v.playback};
}
export function applyEdit(state,request){
 if(!request||request.expected_version!==state.index.version)throw Error('Stale catalogue version: refresh before editing');
 const normalized=movieRequest(request);
 if(normalized.operation==='playback')return {rows:state.rows,config:normalized.config,edited:['playback']};
 if(normalized.operation==='unpublish'){
  const ids=new Set(normalized.ids),rows=state.rows.filter(r=>!ids.has(r.id));
  if(state.rows.length-rows.length!==ids.size)throw Error('Cannot unpublish unknown resource ID');
  return {rows,config:state.config,edited:normalized.ids};
 }
 const proposed=normalized.rows.map(normalizeRow),ids=new Set(),identities=new Set(),byId=new Map(state.rows.map(r=>[r.id,r])),byIdentity=new Map(state.rows.map(r=>[identity(r),r.id]));
 for(const r of proposed){
  if(ids.has(r.id)||identities.has(identity(r)))throw Error('Duplicate edit identity');
  if(byIdentity.has(identity(r))&&byIdentity.get(identity(r))!==r.id)throw Error('Resource identity already exists with another ID');
  if(byId.has(r.id)&&identity(byId.get(r.id))!==identity(r))throw Error('Cannot reassign resource ID');
  ids.add(r.id);identities.add(identity(r));byId.set(r.id,r);
 }
 return {rows:[...byId.values()],config:state.config,edited:[...ids]};
}
export async function execute({store,request,publicRead,apply=false}){
 const state=await loadReleased(store);
 if(!request)return {status:'r2_native_verified',total:state.rows.length,movies:state.rows.filter(r=>r.media_type==='movie').length,version:state.index.version};
 const next=applyEdit(state,request),preview=buildCatalogue(next.rows,next.config);
 if(!apply)return {status:'preview_verified',edited:next.edited,total:preview.total,version:JSON.parse(preview.body).version};
 if(await store.get(INDEX)!==state.raw)throw Error('R2 index changed during edit');
 return {...await publishCatalogue({store,rows:next.rows,config:next.config,publicRead}),edited:next.edited};
}
async function main(){
 const store=await makeR2(process.env,fetch);
 const request=process.env.EDIT_REQUEST_FILE?JSON.parse(await readFile(process.env.EDIT_REQUEST_FILE,'utf8')):null;
 const apply=process.env.APPLY_EDIT==='true';
 // Cutover guard: the legacy database exporter is still authoritative for writes
 // until a separate reviewed transition disables it. Never silently activate.
 if(apply)throw Error('R2-native write cutover not activated; preview only');
 const result=await execute({store,request,apply});
 console.log('R2_NATIVE_ADMIN '+JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
