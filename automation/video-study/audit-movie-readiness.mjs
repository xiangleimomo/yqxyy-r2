import {readFile,readdir,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
const origin='https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev';
const get=async path=>{const r=await fetch(origin+'/'+path,{signal:AbortSignal.timeout(25000),cache:'no-store'});if(!r.ok)throw Error(path+' HTTP '+r.status);return r.json()};
const context={window:{}};vm.runInNewContext(await readFile('js/supabase-config.js','utf8'),context,{timeout:1000});
const {url,publishableKey}=context.window.STORYFOX_SUPABASE;
const db=async(table,params)=>{const u=new URL('/rest/v1/'+table,url);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);const r=await fetch(u,{headers:{apikey:publishableKey},signal:AbortSignal.timeout(20000),cache:'no-store'});if(!r.ok)throw Error(table+' HTTP '+r.status);return r.json()};
const [hub,series,posters,rows,courseCatalog]=await Promise.all([get('data/movie-hub-catalog.json'),get('data/movie-series.json'),get('data/movie-posters.json').catch(()=>({})),db('movie_library',{select:'id,tmdb_id,title,title_zh,year,category,published',media_type:'eq.movie',limit:'1000'}),get('data/video-study/catalog-v2.json')]);
const ids=new Map(rows.map(r=>[Number(r.tmdb_id),r]));
const map=new Map(hub.films.map(f=>[f.id,f]));
const details=await Promise.all(series.map(async s=>({ ...s,...await get('data/movies/'+s.id+'/movies.json')})));
const films=new Map();
for(const s of details)for(const [id,title,titleZh,year] of s.films||[]){
 const f=map.get(id),tmdb=Number(f?.tmdbId);
 if(!Number.isSafeInteger(tmdb)||tmdb<=0)continue;
 if(!films.has(tmdb))films.set(tmdb,{id,tmdb_id:tmdb,title,title_zh:titleZh,year:Number(year)||null,poster_url:posters[id]||'',series:s.id,registered:ids.has(tmdb)});
}
const missing=[...films.values()].filter(f=>!f.registered);
console.log('AUDIT_COUNTS '+JSON.stringify({static_films:films.size,db_films:rows.length,static_missing:missing.length,hub_count:hub.films.length,public_courses:courseCatalog.courses.length}));
for(const f of missing)console.log('MISSING_FILM '+JSON.stringify(f));
const outbox=[];
for(const name of await readdir('automation/video-study/outbox')){if(!/^[a-f0-9]{64}\.json$/.test(name))continue;const x=JSON.parse(await readFile('automation/video-study/outbox/'+name,'utf8'));if(x.movie_resource_id)outbox.push({course_id:x.course_id,movie_resource_id:x.movie_resource_id,series_id:x.series_id,registered:rows.some(r=>r.id===x.movie_resource_id),published:courseCatalog.courses.some(c=>c.id===x.course_id&&c.status==='published')})}
const registration=JSON.parse(await readFile('automation/video-study/movie-subtitle-sources.json','utf8'));
const trackStatus=[];for(const r of registration){try{const v=await get('data/video-study/movie-tracks/'+r.movie_resource_id+'/bundle.json');trackStatus.push({id:r.movie_resource_id,en:v.en?.cues?.length,zh:v.zh?.cues?.length,valid:v.movie_resource_id===r.movie_resource_id&&v.source_kind==='original_full_film'&&v.en?.cues?.length===r.en_count&&v.zh?.cues?.length===r.zh_count})}catch(e){trackStatus.push({id:r.movie_resource_id,error:e.message})}}
const report={missing,films:[...films.values()],outbox,trackStatus};
await writeFile('/tmp/movie-preflight.json',JSON.stringify(report,null,2));
console.log('COURSE_AND_TRACK_AUDIT '+JSON.stringify({outbox,trackStatus}));
