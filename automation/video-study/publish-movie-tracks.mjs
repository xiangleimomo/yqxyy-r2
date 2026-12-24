// Publish an explicitly registered original full-film bilingual source, never join lessons.
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {selectMovieRegistrations} from './movie-track-selection.mjs';
import {makeR2} from '../littlefox-daily/core.mjs';
import {fetchSource,fetchPackageSource,parseIndex,INDEX,checkPublicMovie,verifyCourseReadback} from './publish.mjs';
import {sha} from '../../supabase/functions/video-study-source/protocol.mjs';
import {packageMovieId} from './course-package.mjs';
const allRegistrations=JSON.parse(await readFile(new URL('./movie-subtitle-sources.json',import.meta.url),'utf8'));
let prior=null;
if(process.env.GITHUB_EVENT_NAME==='push'){
 const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'));
 if(!/^[a-f0-9]{40}$/.test(event.before||''))throw Error('Missing preceding movie subtitle registry revision');
 prior=JSON.parse(execFileSync('git',['show',event.before+':automation/video-study/movie-subtitle-sources.json'],{encoding:'utf8',maxBuffer:8*1024*1024}));
}
const registrations=selectMovieRegistrations(allRegistrations,prior,process.env.MOVIE_RESOURCE_ID||'');
if(!registrations.length){console.log('No changed movie subtitle registrations');process.exit(0)}
const store=await makeR2(process.env,fetch);
const index=parseIndex(await store.get(INDEX));
for(const item of registrations){
 const id=item.movie_resource_id;
 if(!/^[a-zA-Z0-9_-]{1,160}$/.test(id))throw Error('Invalid source registration');
 // An original full-film source can be released independently of any lesson.
 // Existing outbox references remain compatible; direct registrations require
 // explicit approval and the exact Pone manifest hash/task identity.
 const out=item.source_outbox?(/^automation\/video-study\/outbox\/[a-f0-9]{64}\.json$/.test(item.source_outbox)?JSON.parse(await readFile(item.source_outbox,'utf8')):null):item;
 if(!out||out.authorized!==true||out.reviewStatus!=='approved'||packageMovieId(out)!==id)throw Error('Full source is not authorized for this movie');
 const rows=index.courses.filter(c=>c.movie_resource_id===id&&c.status==='published');
 if(!(await checkPublicMovie(id)).ready)throw Error('Original movie is not publicly available');
 const {manifest,en,zh}=await (out.schemaVersion===2?fetchPackageSource(out):fetchSource(out.source_url,out.source_sha256));
 console.log(JSON.stringify({movie_resource_id:id,stage:'original_track_readback',en_count:en.length,zh_count:zh.length,source_hashes:{en:manifest.tracks.en.sha256,zh:manifest.tracks.zh?.sha256}}));
 if(manifest.meta.video.type!=='movie'||manifest.meta.video.movie_resource_id!==id||manifest.task_id!==out.task_id)throw Error('Source film identity mismatch');
 if(en.length!==item.en_count||zh.length!==item.zh_count)throw Error('Original full-film track count differs from registered source; refusing to substitute segmented tracks');
 if(rows.length&&(en[0].start_ms>Math.min(...rows.map(c=>c.segment_start_ms))+1000||en.at(-1).end_ms<Math.max(...rows.map(c=>c.segment_end_ms))-1000))throw Error('Source does not cover the published film segments');
 const start=Math.min(en[0].start_ms,zh[0].start_ms),end=Math.max(...en.map(c=>c.end_ms),...zh.map(c=>c.end_ms));
 const body=JSON.stringify({schemaVersion:1,movie_resource_id:id,source_kind:'original_full_film',coverage:item.coverage,source_sha256:out.source_sha256,track_sha256:{en:manifest.tracks.en.sha256,zh:manifest.tracks.zh.sha256},start_ms:start,end_ms:end,en:{language:'en',cues:en},zh:{language:'zh',cues:zh}});
 const key='data/video-study/movie-tracks/'+id+'/bundle.json',before=await store.get(key);
 if(before!==null&&before!==body){const backup='data/video-study/movie-tracks/'+id+'/backup-'+sha(before).slice(0,20)+'.json';if(await store.get(backup)===null)await store.put(backup,before);if(await store.get(backup)!==before)throw Error('Backup verification failed')}
 if(before!==body)await store.put(key,body);
 if(await store.get(key)!==body)throw Error('Signed R2 readback mismatch');
 await verifyCourseReadback(key,body);
 console.log(JSON.stringify({status:'full_film_subtitles_verified',movie_resource_id:id,path:'/'+key,en_count:en.length,zh_count:zh.length,start_ms:start,end_ms:end,sha256:sha(body)}));
}

