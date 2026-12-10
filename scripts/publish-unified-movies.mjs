// Administrative export only. The released R2 index is the single public
// movie/TV authority; static shelves provide presentation and old route aliases.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {publicConfig,readPublished,validate} from './sync-movie-library-r2.mjs';
import {makeR2} from '../automation/littlefox-daily/core.mjs';
export const INDEX='data/movie-library/v2/index.json';
const digest=s=>createHash('sha256').update(s).digest('hex');
const categories=['animated','kids','animation','documentary'];
const cleanId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id);
export function buildCatalogue(rows,config){
 validate(rows);
 if(!rows.length)throw Error('Empty public catalogue');
 if(!config||!Array.isArray(config.providers))throw Error('Invalid playback config');
 const identity=new Set(),ids=new Set(),movies=[],shows=new Map(),objects=[];
 const root='data/movie-library/v2/objects/';
 function object(rows){
  const body=JSON.stringify({schemaVersion:2,rows}),sha256=digest(body),key=root+sha256+'.json';
  objects.push({key,body});return '/'+key;
 }
 const publicRow=r=>{
  const {created_at,updated_at,...rest}=r;
  // Never export arbitrary private/admin columns.
  return Object.fromEntries(['id','category','media_type','tmdb_id','title','title_zh','year','poster_url','overview','season_number','episode_number','published','sort_order','playback_sources'].map(k=>[k,rest[k]]));
 };
 const sorted=rows.map(publicRow).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
 for(const row of sorted){
  if(!cleanId(row.id)||!categories.includes(row.category)||!Number.isSafeInteger(row.tmdb_id)||row.tmdb_id<1)throw Error('Invalid resource identity '+row.id);
  const k=row.media_type==='movie'?'movie:'+row.tmdb_id:['tv',row.tmdb_id,row.season_number,row.episode_number].join(':');
  if(identity.has(k)||ids.has(row.id))throw Error('Duplicate resource identity '+k);
  identity.add(k);ids.add(row.id);
  if(row.media_type==='movie'){movies.push(row);continue}
  const key=row.category+':'+row.tmdb_id;
  if(!shows.has(key))shows.set(key,[]);
  shows.get(key).push(row);
 }
 const summary=r=>Object.fromEntries(['id','category','media_type','tmdb_id','title','title_zh','year','poster_url','season_number','episode_number','sort_order','published'].map(k=>[k,r[k]]));
 const moviePath=object(movies);
 const catalogue=movies.map(r=>({...summary(r),episode_count:1,detail_path:moviePath}));
 const showIndex=[];
 for(const [key,group] of shows){
  group.sort((a,b)=>a.season_number-b.season_number||a.episode_number-b.episode_number);
  const path=object(group),seasons=new Map();
  for(const row of group)seasons.set(row.season_number,(seasons.get(row.season_number)||0)+1);
  catalogue.push({...summary(group[0]),episode_count:group.length,detail_path:path});
  showIndex.push({key,tmdb_id:group[0].tmdb_id,category:group[0].category,detail_path:path,seasons:[...seasons].map(([season_number,episode_count])=>({season_number,episode_count})),episodes:group.map(r=>({id:r.id,season_number:r.season_number,episode_number:r.episode_number}))});
 }
 catalogue.sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)||a.id.localeCompare(b.id));
 showIndex.sort((a,b)=>a.key.localeCompare(b.key));
 const data={rows:catalogue,shows:showIndex,movie_detail_path:moviePath,playback:config,total:rows.length};
 const body=JSON.stringify({schemaVersion:2,version:digest(JSON.stringify(data)),...data});
 return {body,objects,movies:movies.length,total:rows.length,shows:shows.size};
}
export async function publishCatalogue({store,rows,config,publicRead,verifyAll=true}){
 const built=buildCatalogue(rows,config),old=await store.get(INDEX);
 if(old!==null){const v=JSON.parse(old);if(v.schemaVersion!==2||!Number.isSafeInteger(v.total)||built.total<Math.floor(v.total*.75))throw Error('Unexpected catalogue change; refusing overwrite')}
 // Scheduled checks avoid re-reading all immutable objects when the exact released index is unchanged.
 if(!verifyAll&&old===built.body){if(publicRead)await publicRead(INDEX,built.body);return {status:'unchanged_verified',total:built.total,movies:built.movies,shows:built.shows,objects:built.objects.length,version:JSON.parse(built.body).version}}
 for(const obj of built.objects){const before=await store.get(obj.key);if(before!==null&&before!==obj.body)throw Error('Immutable catalogue object conflict');if(before===null)await store.put(obj.key,obj.body);if(await store.get(obj.key)!==obj.body)throw Error('Catalogue detail readback mismatch');if(publicRead)await publicRead(obj.key,obj.body)}
 if(old!==built.body){
  if(old!==null){const backup='data/movie-library/v2/backups/'+digest(old)+'.json';if(await store.get(backup)===null)await store.put(backup,old);if(await store.get(backup)!==old)throw Error('Backup verification failed')}
  if(await store.get(INDEX)!==old)throw Error('Catalogue changed concurrently');
  await store.put(INDEX,built.body);
 }
 if(await store.get(INDEX)!==built.body)throw Error('Catalogue index readback mismatch');
 if(publicRead)await publicRead(INDEX,built.body);
 return {status:'verified',total:built.total,movies:built.movies,shows:built.shows,objects:built.objects.length,version:JSON.parse(built.body).version};
}
async function main(){
 const auth=await publicConfig(),rows=await readPublished(auth);
 async function get(table,params){
  const u=new URL('/rest/v1/'+table,auth.url);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const r=await fetch(u,{headers:{apikey:auth.key},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(table+' HTTP '+r.status);return r.json();
 }
 const [rules,providers]=await Promise.all([get('movie_direct_rule',{select:'id,movie_url,tv_url,enabled,updated_at',id:'eq.1'}),get('movie_source_providers',{select:'id,name,movie_url,tv_url,enabled,sort_order',enabled:'eq.true',order:'sort_order.asc,id.asc'})]);
 const config={directRule:rules[0]||null,providers};
 const store=await makeR2(process.env,fetch);
 const publicRead=async(key,body)=>{
  for(let n=0;n<3;n++){try{const r=await fetch('https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/'+key+'?verify='+digest(body).slice(0,20),{signal:AbortSignal.timeout(25000),cache:'no-store'});if(r.ok&&await r.text()===body)return}catch{}}
  throw Error('Public R2 catalogue readback failed '+key);
 };
 console.log('UNIFIED_MOVIE_CATALOGUE '+JSON.stringify(await publishCatalogue({store,rows,config,publicRead,verifyAll:process.env.GITHUB_EVENT_NAME!=='schedule'})));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
