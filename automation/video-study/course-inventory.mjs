// Reconcile reviewed GitHub outbox with the authoritative R2 indexes.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {isCourse} from '../../supabase/functions/video-study-source/protocol.mjs';
import {validPackage,packageMovieId} from './course-package.mjs';
export async function readOutbox(){
 const dir='automation/video-study/outbox/';
 return Promise.all((await readdir(dir)).filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).sort().map(async n=>{const path=dir+n;try{return {path,out:JSON.parse(await readFile(path,'utf8'))}}catch{return {path,out:null}}}));
}
export function inventory(items,catalog,movies){
 if(catalog?.schemaVersion!==1||!Array.isArray(catalog.courses)||movies?.schemaVersion!==2||!Array.isArray(movies.rows))throw Error('R2 indexes unavailable or invalid');
 const byId=new Map(),counts=new Map(),filmIds=new Set(movies.rows.filter(r=>r.media_type==='movie'&&r.published===true).map(r=>r.id));
 for(const c of catalog.courses){if(!isCourse(c.id)||byId.has(c.id)||!['published','offline'].includes(c.status))throw Error('Invalid or duplicate course index identity');byId.set(c.id,c)}
 for(const {out} of items)if(out&&isCourse(out.course_id))counts.set(out.course_id,(counts.get(out.course_id)||0)+1);
 return items.map(({path,out})=>{
  const base={path,course_id:out?.course_id||null,task_id:out?.task_id||null,movie_resource_id:packageMovieId(out)||null,series_id:out?.series_id||null,episode_number:out?.episode_number||null};
  let status;
  if(!validPackage(out)||path!=='automation/video-study/outbox/'+out.task_id+'.json')status='invalid_or_unapproved';
  else if(counts.get(out.course_id)!==1)status='duplicate_outbox_identity';
  else {const current=byId.get(out.course_id);
   if(current?.status==='offline')status='offline_preserved';
   else if(out.enrichment_only===true&&!current)status='enrichment_missing_existing_course';
   else if(out.enrichment_only===true&&current.task_id===out.task_id&&current.course_path===out.expected_previous_path&&(current.movie_resource_id||null)===base.movie_resource_id)status='pending_publication';
   else if(current)status=current.task_id!==out.task_id||((current.movie_resource_id||null)!==base.movie_resource_id)?'published_identity_conflict':'published_indexed';
   else if(base.movie_resource_id&&!filmIds.has(base.movie_resource_id))status='blocked_movie_not_in_r2';
   else if(catalog.courses.some(c=>c.id!==out.course_id&&((out.series_id&&c.series_id===out.series_id&&c.episode_number===out.episode_number)||(base.movie_resource_id&&c.movie_resource_id===base.movie_resource_id&&c.series_id!==out.series_id))))status='published_identity_conflict';
   else status='pending_publication';
  }
  return {...base,status};
 });
}
export function pendingPaths(rows,{limit=12,rotation=0}={}){
 if(!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(rotation)||rotation<0)throw Error('Invalid recovery batch');
 const selected=rows.filter(x=>x.status==='pending_publication').sort((a,b)=>String(a.series_id||a.course_id).localeCompare(String(b.series_id||b.course_id))||(a.episode_number||0)-(b.episode_number||0)||a.path.localeCompare(b.path));
 // Rotate whole batches so a permanently invalid item cannot starve later courses.
 const batches=Math.ceil(selected.length/limit);
 const start=batches?rotation%batches*limit:0;
 return selected.slice(start,start+limit).map(x=>x.path);
}
export function selectCourse(items,id){
 if(!isCourse(id))throw Error('Invalid course selector');
 const selected=items.filter(x=>x.out?.course_id===id);
 if(selected.length!==1)throw Error('Expected exactly one GitHub outbox for '+id+'; found '+selected.length);
 const {path,out}=selected[0];if(!validPackage(out)||path!=='automation/video-study/outbox/'+out.task_id+'.json')throw Error('Course outbox is not authorized and reviewed');
 return [path];
}
async function main(){
 const base='https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/';
 const get=async key=>{const r=await fetch(base+key,{cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});if(!r.ok)throw Error(key+' HTTP '+r.status);return r.json()};
 const [items,catalog,movies]=await Promise.all([readOutbox(),get('data/video-study/catalog-v2.json'),get('data/movie-library/v2/index.json')]);
 const rows=inventory(items,catalog,movies),counts={};for(const row of rows)counts[row.status]=(counts[row.status]||0)+1;
 // This is discovery only. A matching index row is not evidence of content-level readback.
 const report={schemaVersion:1,checked_at:new Date().toISOString(),outbox_count:items.length,r2_index_count:catalog.courses.length,counts,rows};
 await writeFile('/tmp/video-study-inventory.json',JSON.stringify(report,null,2)+'\n');
 console.log('COURSE_INVENTORY '+JSON.stringify({outbox_count:items.length,r2_index_count:catalog.courses.length,counts}));
 for(const row of rows.filter(r=>r.status!=='published_indexed'))console.log('COURSE_CHECK '+JSON.stringify(row));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
