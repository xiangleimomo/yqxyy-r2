// Publish an explicitly registered original full-film bilingual source, never join lessons.
import {readFile} from 'node:fs/promises';
import {makeR2} from '../littlefox-daily/core.mjs';
import {fetchSource,fetchPackageSource,parseIndex,INDEX,checkPublicMovie} from './publish.mjs';
import {sha,boundedText} from '../../supabase/functions/video-study-source/protocol.mjs';
import {packageMovieId} from './course-package.mjs';
const registrations=JSON.parse(await readFile(new URL('./movie-subtitle-sources.json',import.meta.url),'utf8'));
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
 let ok=false;
 for(let i=0;i<3;i++){try{const r=await fetch('https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/'+key+'?verify='+sha(body).slice(0,20),{redirect:'error',signal:AbortSignal.timeout(20000),cache:'no-store'});if(await boundedText(r,8*1024*1024)===body){ok=true;break}}catch{}}
 if(!ok)throw Error('Public R2 readback mismatch');
 console.log(JSON.stringify({status:'full_film_subtitles_verified',movie_resource_id:id,path:'/'+key,en_count:en.length,zh_count:zh.length,start_ms:start,end_ms:end,sha256:sha(body)}));
}
