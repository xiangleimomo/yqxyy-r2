import {readFile,writeFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {buildLearningV3} from './learning-v3.mjs';
import {makeR2} from '../littlefox-daily/core.mjs';
import {sha,isPone,isTask,isCourse,levels,validateManifest,validateTrack,boundedText} from '../../supabase/functions/video-study-source/protocol.mjs';
import C from '../../assets/video-study/v1-core.js';
import {readOutbox,selectCourse,inventory,pendingPaths} from './course-inventory.mjs';
import {validatePackage,packageMovieId} from './course-package.mjs';
export const INDEX='data/video-study/catalog-v2.json';
export function parseIndex(raw){
 if(raw===null)return {schemaVersion:1,courses:[]};
 const d=JSON.parse(raw);if(d.schemaVersion!==1||!Array.isArray(d.courses)||d.courses.length>10000)throw Error('Invalid existing R2 catalog; refusing overwrite');
 const ids=new Set();
 for(const c of d.courses){if(!isCourse(c.id)||!isTask(c.task_id)||!['published','offline'].includes(c.status)||!levels.includes(c.cefr)||!(/^\/data\/video-study\/published\/vs-[a-z0-9_-]{1,97}\/[a-f0-9]{20}\/course\.json$/.test(c.course_path)&&c.course_path.startsWith('/data/video-study/published/'+c.id+'/'))||ids.has(c.id))throw Error('Invalid or duplicate R2 catalog entry');ids.add(c.id)}
 return d;
}
export async function fetchSource(url,digest,http=fetch){
 if(!isPone(url)||!isTask(digest))throw Error('Untrusted source manifest address or digest');
 const get=async u=>boundedText(await http(u,{redirect:'error',signal:AbortSignal.timeout(20000)}));
 const raw=await get(url);if(sha(raw)!==digest)throw Error('Source manifest digest mismatch');
 const manifest=validateManifest(JSON.parse(raw)),en=validateTrack(await get(manifest.tracks.en.url),manifest.tracks.en,'en'),zh=manifest.tracks.zh?validateTrack(await get(manifest.tracks.zh.url),manifest.tracks.zh,'zh'):[];
 return {manifest,en,zh};
}
export async function fetchPackageSource(out,http=fetch){
 const embedded=validatePackage(out);
 if(!embedded)return fetchSource(out.source_url,out.source_sha256,http);
 // Direct package: no APP submission, Supabase task row, GitHub inbox or prepare artifact required.
 // Only the actual authorized original tracks are fetched from Pone.
 const get=async ref=>boundedText(await http(ref.url,{redirect:'error',signal:AbortSignal.timeout(20000)}));
 const en=validateTrack(await get(embedded.tracks.en),embedded.tracks.en,'en');
 const zh=embedded.tracks.zh?validateTrack(await get(embedded.tracks.zh),embedded.tracks.zh,'zh'):[];
 return {manifest:embedded,en,zh};
}
export function seriesMetadata(out,meta){
 const v=meta.video||{},m=String(v.url||"").match(/\/video\/(BV[0-9A-Za-z]{10})(?:[/?#]|$)/);
 const result={};if(v.type==="bilibili"&&m){result.bvid=m[1];result.bili_page=Number(new URL(v.url).searchParams.get("p"))||1}
 if(out.series_id!==undefined){if(typeof out.series_id!=="string"||!(/^[a-z0-9_-]{1,100}$/).test(out.series_id)||typeof out.series_title_zh!=="string"||!out.series_title_zh.trim()||out.series_title_zh.length>180||!Number.isInteger(out.episode_number)||out.episode_number<1||out.episode_number>10000)throw Error("Invalid series metadata");result.series_id=out.series_id;result.series_title_zh=out.series_title_zh.trim();result.episode_number=out.episode_number;
 if(out.series_title_en!==undefined){if(typeof out.series_title_en!=="string"||out.series_title_en.length>180)throw Error("Invalid series English title");result.series_title_en=out.series_title_en.trim()}
 if(out.series_cover_url!==undefined){if(typeof out.series_cover_url!=="string"||!(/^(https:\/\/|\/data\/)/).test(out.series_cover_url)||out.series_cover_url.length>2000)throw Error("Invalid series cover");result.series_cover_url=out.series_cover_url}}
 if(out.segment_start_ms!==undefined||out.segment_end_ms!==undefined){if(!result.series_id||!Number.isInteger(out.segment_start_ms)||!Number.isInteger(out.segment_end_ms)||out.segment_start_ms<0||out.segment_end_ms<=out.segment_start_ms||out.segment_end_ms>86400000||(meta.duration_seconds>0&&out.segment_end_ms>meta.duration_seconds*1000+1000))throw Error("Invalid episode segment");result.segment_start_ms=out.segment_start_ms;result.segment_end_ms=out.segment_end_ms}
 const movieId=packageMovieId(out);
 if(movieId!==undefined){if(!C.movieResourceId(movieId)||!result.series_id||result.segment_start_ms===undefined||v.type==="bilibili")throw Error("Invalid shared movie resource");result.movie_resource_id=movieId}
 if(v.type==='movie'&&result.movie_resource_id!==v.movie_resource_id)throw Error('Reviewed movie resource must match the source manifest');
 return result;
}
export function buildCourse(out,source){
 const {manifest:m}=source;let {en,zh}=source;
 const series=seriesMetadata(out,m.meta);
 if(series.segment_start_ms!==undefined){const a=series.segment_start_ms,b=series.segment_end_ms;en=en.filter(c=>c.start_ms>=a&&c.end_ms<=b);zh=zh.filter(c=>c.start_ms<b&&c.end_ms>a).map(c=>({...c,start_ms:Math.max(a,c.start_ms),end_ms:Math.min(b,c.end_ms)}));if(!en.length)throw Error("Episode segment contains no complete English cues")}
 if(![1,2].includes(out?.schemaVersion)||out.reviewStatus!=='approved'||out.authorized!==true||out.task_id!==m.task_id||out.course_id!==m.meta.course_id||!levels.includes(out.cefr)||!String(out.reviewNotes||'').trim())throw Error('Reviewed GPT outbox is required');
 // Source English and original Chinese are reconstructed from the verified
 // Pone assets, never from the GitHub outbox. Stable IDs refer to English cues.
 const subtitles=C.projectSubtitles(en,zh),translations=out.zh_by_cue||{},highlights=out.highlights_by_cue||{};
 if(typeof translations!=='object'||Array.isArray(translations)||typeof highlights!=='object'||Array.isArray(highlights))throw Error('Invalid cue annotations');
 const ids=new Set(subtitles.map(c=>c.id));
 if(Object.keys(translations).some(id=>!ids.has(id))||Object.keys(highlights).some(id=>!ids.has(id)))throw Error('Annotation refers to unknown cue');
 for(const c of subtitles){if(Object.hasOwn(translations,c.id)){const z=translations[c.id];if(typeof z!=='string'||!z.trim()||z.length>3000)throw Error('Invalid GPT translation');c.zh=z.trim()}if(!zh.length&&!c.zh)throw Error('Missing reviewed Chinese translation for '+c.id);c.highlights=highlights[c.id]||[]}
 const words=out.words,grammar=out.grammar,quiz=C.validateTenQuestions(out.quiz),quiz_fallbacks=out.quiz_fallbacks||[];
 for(const key of ['title_zh','title_en'])if(out[key]!==undefined&&(typeof out[key]!=='string'||out[key].length>180||(key==='title_zh'&&!out[key].trim())))throw Error('Invalid reviewed title');
 if(!Array.isArray(words)||!words.length||words.length>10||!Array.isArray(grammar)||!grammar.length||!Array.isArray(quiz)||!quiz.length)throw Error('GPT teaching materials are incomplete');
 if(words.some(w=>!w.id||!w.meaning_zh||!['high','medium','low','unknown'].includes(w.frequency))||grammar.some(g=>!g.point_id)||quiz.some(q=>!q.id))throw Error('Incomplete teaching item');
 if(out.grammar_reference_version===1&&grammar.some(g=>typeof g.curriculum_point_id!=='string'||!g.curriculum_point_id.trim()||typeof g.curriculum_point_name!=='string'||!g.curriculum_point_name.trim()||typeof g.explanation_zh!=='string'||!g.explanation_zh.trim()))throw Error('Grammar point requires reviewed curriculum point ID, name and explanation');
 const media=series.movie_resource_id?{movie_resource_id:series.movie_resource_id}:m.meta.video.type==='bilibili'?{bilibili_url:m.meta.video.url}:{video_url:m.meta.video.url};
 const pack=C.validate({schemaVersion:'1.0',status:'published',course:{id:m.meta.course_id,title_zh:out.title_zh||m.meta.title_zh,title_en:out.title_en||m.meta.title_en,cefr:out.cefr,series:series.series_title_zh||'视频精学',category:m.meta.category,...series},media:{...media,...(series.segment_start_ms!==undefined?{segment_start_ms:series.segment_start_ms,segment_end_ms:series.segment_end_ms}:{})},subtitles,words,grammar,quiz,quiz_fallbacks,source:{task_id:m.task_id,manifest_url:out.source_url,manifest_sha256:out.source_sha256},review:{status:'approved',notes:out.reviewNotes}});
 for(const c of subtitles){if(!Array.isArray(c.highlights)||c.highlights.length>1||(c.highlights.length&&!C.getHighlight(c,words)))throw Error('Invalid word highlight '+c.id)}
 const finalZh=zh.length?zh:subtitles.map(c=>({start_ms:c.start_ms,end_ms:c.end_ms,text:c.zh}));
 const tracks={en:{language:'en',cues:en},zh:{language:'zh',cues:finalZh,origin:zh.length?'source':'gpt_translation'}};
 if(out.schemaVersion===2){pack.course.cover_url=m.meta.cover_url;pack.course.duration_seconds=series.segment_start_ms!==undefined?Math.ceil((series.segment_end_ms-series.segment_start_ms)/1000):m.meta.duration_seconds;delete pack.source.manifest_url;pack.source.source_manifest=m;}
 if(out.learning_v3!==undefined)pack.learning_v3=buildLearningV3(out.learning_v3,subtitles);
 const revision=sha(JSON.stringify({pack,tracks})).slice(0,20),base='data/video-study/published/'+pack.course.id+'/'+revision+'/';
 pack.media.subtitle_tracks={en:'/'+base+'en.json',zh:'/'+base+'zh.json'};
 return {pack,base,objects:[{key:base+'en.json',body:JSON.stringify(tracks.en)},{key:base+'zh.json',body:JSON.stringify(tracks.zh)},{key:base+'course.json',body:JSON.stringify(pack)}],path:'/'+base+'course.json'};
}
// Course storage and public catalogue activation are separate. Public API uses
// the same published-only movie lookup as the app; an unavailable lookup fails closed.
// Same released R2 catalogue as APP/web. Playback availability is checked
// separately from a course's resource identity; no Supabase runtime dependency.
export async function checkPublicMovie(id,{fetcher=fetch}={}){
 if(!C.movieResourceId(id))throw Error('Invalid movie resource ID');
 try{
  const response=await fetcher('https://yqxxyy.netlify.app/data/movie-library/v2/index.json',{redirect:'error',signal:AbortSignal.timeout(20000),cache:'no-store'});
  if(!response.ok)return {ready:false,reason:'movie_lookup_unavailable'};
  const v=JSON.parse(await boundedText(response,8*1024*1024));
  if(v?.schemaVersion!==2||!/^[a-f0-9]{64}$/.test(v.version||'')||!Array.isArray(v.rows))return {ready:false,reason:'movie_lookup_unavailable'};
  const rows=v.rows.filter(r=>r.id===id&&r.media_type==='movie'&&r.published===true);
  if(rows.length!==1||!Number.isSafeInteger(rows[0].tmdb_id)||rows[0].tmdb_id<1||!/^\/data\/movie-library\/v2\/objects\/[a-f0-9]{64}\.json$/.test(rows[0].detail_path||''))return {ready:false,reason:'movie_not_published_or_not_visible'};
  return {ready:true};
 }catch{return {ready:false,reason:'movie_lookup_unavailable'}}
}
// Existing courses are only revised if the candidate reconstructs exactly
// the same teaching, source, timing and quiz data. The revision changes its
// media track paths, not their content; paths are checked before comparison.
function preservedCourseSnapshot(pack,coursePath){
 const stem=coursePath.slice(0,-'course.json'.length);
 if(!isDeepStrictEqual(pack?.media?.subtitle_tracks,{en:stem+'en.json',zh:stem+'zh.json'}))throw Error('Enrichment subtitle paths must match their revision');
 const {learning_v3,...rest}=pack;
 const {subtitle_tracks,...media}=rest.media;
 return {...rest,media};
}
async function checkEnrichment(store,old,built){
 const oldPath=old.course_path,stem=oldPath.slice(1,-'course.json'.length);
 const [prior,en,zh]=await Promise.all([store.get(oldPath.slice(1)),store.get(stem+'en.json'),store.get(stem+'zh.json')]);
 if(prior===null||en===null||zh===null)throw Error('Enrichment requires existing R2 course and both subtitle objects');
 const snap=JSON.parse(prior);
 if(!isDeepStrictEqual(preservedCourseSnapshot(snap,oldPath),preservedCourseSnapshot(built.pack,built.path))||en!==built.objects[0].body||zh!==built.objects[1].body)throw Error('Enrichment differs from existing immutable course data');
 // Prior additions may be improved, but cannot silently disappear.
 const keys={words:x=>JSON.stringify([x.lemma,x.pos]),phrases_usage:x=>x.expression,grammar:x=>x.point_name};
 for(const [kind,key] of Object.entries(keys)){
  const next=new Set(built.pack.learning_v3[kind].map(key));
  if(snap.learning_v3?.[kind]?.some(x=>!next.has(key(x))))throw Error('Enrichment drops an existing V3 teaching item');
 }
}
export async function publish(out,{store,http=fetch,publicRead,now=new Date(),movieAvailability=checkPublicMovie}){
 if(!isCourse(out.course_id)||!isTask(out.task_id))throw Error('Invalid outbox identity');
 const source=await fetchPackageSource(out,http),built=buildCourse(out,source);
 const oldRaw=await store.get(INDEX),index=parseIndex(oldRaw),old=index.courses.find(c=>c.id===out.course_id);
 if(old?.status==='offline')return {status:'offline_preserved',task_id:out.task_id,course_id:out.course_id,path:old.course_path,catalog_updated:false};
 const grouping=seriesMetadata(out,source.manifest.meta);if(grouping.movie_resource_id&&index.courses.some(c=>c.id!==out.course_id&&((c.series_id===grouping.series_id&&c.movie_resource_id&&c.movie_resource_id!==grouping.movie_resource_id)||(c.movie_resource_id===grouping.movie_resource_id&&c.series_id!==grouping.series_id))))throw Error("Shared movie resource must use one series");if(grouping.series_id&&index.courses.some(c=>c.id!==out.course_id&&c.series_id===grouping.series_id&&c.episode_number===grouping.episode_number))throw Error("Series episode number already exists");
 if(old&&old.course_path!==built.path&&out.expected_previous_path!==old.course_path)throw Error('Existing course revision differs; explicit expected_previous_path required');
 const enrichment=out.enrichment_only===true;
 if(out.enrichment_only!==undefined&&!enrichment)throw Error('Invalid enrichment_only marker');
 if(enrichment&&(!old||!built.pack.learning_v3||old.task_id!==out.task_id||typeof out.expected_previous_path!=='string'||!new RegExp('^/data/video-study/published/'+out.course_id+'/[a-f0-9]{20}/course\\.json$').test(out.expected_previous_path)))throw Error('Enrichment requires an existing course with same task identity and exact previous path');
 if(old&&old.course_path!==built.path&&built.pack.learning_v3&&!enrichment)throw Error('V3 revisions of existing courses require enrichment_only');
 if(enrichment&&old.course_path!==built.path)await checkEnrichment(store,old,built);
 const availability=grouping.movie_resource_id?await movieAvailability(grouping.movie_resource_id):{ready:true};
 // Keep any existing public revision untouched when the movie is not ready.
 // Reviewed and explicitly authorized course objects can still be stored and verified.
 if(old&&old.course_path===built.path&&availability.ready===true){
  for(const o of built.objects){if(await store.get(o.key)!==o.body)throw Error('Existing revision readback mismatch');if(publicRead)await publicRead(o.key,o.body)}
  if(publicRead)await publicRead(INDEX,oldRaw);
  return {status:'already_published_verified',task_id:out.task_id,path:built.path,course_id:out.course_id};
 }
 for(const o of built.objects){const prior=await store.get(o.key);if(prior!==null&&prior!==o.body)throw Error('Immutable revision conflict');if(prior===null)await store.put(o.key,o.body);if(await store.get(o.key)!==o.body)throw Error('R2 readback mismatch');if(publicRead)await publicRead(o.key,o.body)}
 if(availability.ready!==true)return {status:'staged_verified',reason:availability.reason||'movie_not_ready',task_id:out.task_id,course_id:out.course_id,movie_resource_id:grouping.movie_resource_id,path:built.path,objects:built.objects.length,catalog_updated:false};
 const meta=source.manifest.meta,row=enrichment?{...old,course_path:built.path,updated_at:now.toISOString()}:{id:built.pack.course.id,task_id:out.task_id,title_zh:built.pack.course.title_zh,title_en:built.pack.course.title_en,category:meta.category,cefr:out.cefr,cover_url:meta.cover_url,duration_seconds:out.segment_start_ms!==undefined?Math.ceil((out.segment_end_ms-out.segment_start_ms)/1000):meta.duration_seconds,...seriesMetadata(out,meta),course_path:built.path,featured:old?.featured??(out.schemaVersion===2?out.catalog_metadata.featured:false),sort_order:old?.sort_order??(out.schemaVersion===2?out.catalog_metadata.sort_order:0),status:old?.status||'published',published_at:old?.published_at||now.toISOString(),updated_at:now.toISOString()};
 if(oldRaw!==null){const backup='data/video-study/backups/catalog-'+sha(oldRaw).slice(0,20)+'.json';if(await store.get(backup)===null)await store.put(backup,oldRaw);if(await store.get(backup)!==oldRaw)throw Error('Catalog backup verification failed')}
 if(await store.get(INDEX)!==oldRaw)throw Error('Catalog changed during publication; retry');
 const next=JSON.stringify({schemaVersion:1,courses:[...index.courses.filter(c=>c.id!==row.id),row]});
 await store.put(INDEX,next);if(await store.get(INDEX)!==next)throw Error('Catalog readback mismatch');if(publicRead)await publicRead(INDEX,next);
 return {status:'published_verified',task_id:out.task_id,course_id:out.course_id,path:built.path,objects:built.objects.length};
}
export function selectSeries(items,seriesId){
 if(!/^[a-z0-9_-]{1,100}$/.test(seriesId))throw Error('Invalid series selector');
 const selected=items.filter(x=>x.out.series_id===seriesId).sort((a,b)=>a.out.episode_number-b.out.episode_number);
 const numbers=new Set();for(const {out} of selected){if(!Number.isInteger(out.episode_number)||out.episode_number<1||numbers.has(out.episode_number))throw Error('Invalid or duplicate series episode number');numbers.add(out.episode_number)}
 return selected.map(x=>x.path);
}
async function outboxPaths(manual){
 const dir='automation/video-study/outbox/';
 if(manual.startsWith('course:'))return selectCourse(await readOutbox(),manual.slice(7));
 if(manual.startsWith('series:')){
  const items=[];for(const name of await readdir(dir)){if(/^[a-f0-9]{64}\.json$/.test(name)){const path=dir+name;items.push({path,out:JSON.parse(await readFile(path,'utf8'))})}}
  return selectSeries(items,manual.slice(7));
 }
 if(manual)return [manual];
 let before='HEAD^';if(process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_EVENT_PATH){const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'));if(/^[a-f0-9]{40}$/.test(event.before||'')&&!/^0+$/.test(event.before))before=event.before;}
 return execFileSync('git',['diff','--name-only','--diff-filter=AM',before,'HEAD','--',dir],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
}
// R2 is private: verify the very same bytes through the existing application
// data gateway, in addition to the authenticated R2 store readback in publish().
// Do not turn the public bucket back on, or weaken the byte comparison.
export async function verifyCourseReadback(key,body,http=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms))){
 if(key!==INDEX&&!/^data\/video-study\/published\/vs-[a-z0-9_-]{1,97}\/[a-f0-9]{20}\/(?:en|zh|course)\.json$/.test(key)&&!/^data\/video-study\/movie-tracks\/tmdb-movie-[1-9][0-9]*\/bundle\.json$/.test(key))throw Error('Invalid course readback key');
 const url='https://yqxxyy.netlify.app/'+key+'?verify='+sha(body).slice(0,20);
 for(let i=0;i<3;i++){try{const r=await http(url,{redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'});if(await boundedText(r,8*1024*1024)===body)return}catch{}if(i<2)await wait(1500)}
 throw Error('Application R2 readback failed for '+key);
}
async function main(){
 const report={status:'started',items:[]};
 try{
  const manual=(process.env.OUTBOX_PATH||'').trim();
  const store=await makeR2(process.env,fetch);
  const requestedRecovery=manual==='pending'||process.env.GITHUB_EVENT_NAME==='schedule';
  let paths=requestedRecovery?[]:await outboxPaths(manual);
  const recovery=requestedRecovery||(!manual&&!paths.length);
  report.mode=recovery?'reconcile_pending':'explicit_or_push';
  if(recovery){
   const [items,raw,movieRaw]=await Promise.all([readOutbox(),store.get(INDEX),store.get('data/movie-library/v2/index.json')]);
   if(raw===null||movieRaw===null)throw Error('Authoritative R2 index missing; recovery stopped');
   const movies=JSON.parse(movieRaw);if(!/^[a-f0-9]{64}$/.test(movies.version||''))throw Error('Invalid R2 movie index version');
   const rows=inventory(items,parseIndex(raw),movies),counts={};
   for(const row of rows)counts[row.status]=(counts[row.status]||0)+1;
   report.inventory_counts=counts;
   report.exceptions=rows.filter(x=>!['published_indexed','pending_publication','offline_preserved'].includes(x.status));
   paths=pendingPaths(rows,{limit:12,rotation:Math.floor(Date.now()/3600000)});
   report.pending_count=counts.pending_publication||0;
   report.selected_count=paths.length;
   if(!paths.length){report.status=report.exceptions.length?'blocked_needs_attention':'no_pending_publication';if(report.exceptions.length)process.exitCode=1;return;}
  }
  const publicRead=verifyCourseReadback;
  for(const path of paths){
   if(!/^automation\/video-study\/outbox\/[a-f0-9]{64}\.json$/.test(path))throw Error('Invalid outbox path');
   const out=JSON.parse(await readFile(path,'utf8'));if(!path.endsWith('/'+out.task_id+'.json'))throw Error('Outbox filename does not match task');
   try{
    const result=await publish(out,{store,publicRead});report.items.push(result);
   }catch(error){
    if(!recovery)throw error;
    report.items.push({status:'failed',task_id:out.task_id,course_id:out.course_id,error:String(error.message).replace(/https?:\/\/\S+/g,'[URL]').slice(0,400)});
   }
  }
  const verified=report.items.filter(x=>['published_verified','already_published_verified'].includes(x.status)).length;
  if(report.items.some(x=>x.status==='failed')||report.exceptions?.length)process.exitCode=1;
  report.status=verified===report.items.length?'published_verified':verified>0?'partially_published_verified':report.items.every(x=>x.status==='staged_verified')?'staged_verified':report.items.every(x=>x.status==='offline_preserved')?'offline_preserved':'not_published';
 }catch(e){report.status='failed';report.error=String(e.message).replace(/https?:\/\/\S+/g,'[URL]').slice(0,400);process.exitCode=1}
 finally{await writeFile('/tmp/video-study-publish-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report))}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();

