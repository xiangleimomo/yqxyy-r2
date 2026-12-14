import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

export const requestPath='automation/littlefox-daily/watch-supplements/three-kingdoms-07-08.json';
const key='data/three-kingdoms/episodes.json';
const targets=new Map([[7,'C0013403'],[8,'C0013404']]);
const sha=s=>createHash('sha256').update(s).digest('hex');
const validSha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);

export function planWatchEnable(raw){
 const rows=JSON.parse(raw);
 assert(Array.isArray(rows),'Missing episode index');
 for(const [n,cid] of targets){
  const hits=rows.filter(x=>x.episodeId===n||x.sourceContentId===cid);
  assert(hits.length===1,'Missing or duplicate episode');
  const e=hits[0];
  assert(e.episodeId===n&&e.sourceContentId===cid&&e.storyBook?.contentId===cid,'Unexpected episode identity');
  assert(e.modules?.watch===false&&e.modules.read===true,'Unexpected episode module state');
  assert(typeof e.video?.hlsUrl==='string'&&new URL(e.video.hlsUrl).protocol==='https:','No existing HLS configuration');
  for(const k of ['english','chinese','englishChinese'])assert(typeof e.subtitleTracks?.[k]==='string'&&e.subtitleTracks[k],'Missing existing subtitle track');
  e.modules.watch=true;
 }
 return JSON.stringify(rows,null,2)+'\n';
}

export async function applyWatchEnable({manifest,store,allowPublish=false}){
 assert.deepEqual(Object.keys(manifest).sort(),['authorization','beforeSha256','afterSha256','reviewStatus'].sort(),'Unexpected manifest fields');
 assert(manifest.authorization==='Sentinel_cc9e3c424cec8191aa7ec396afa0d0e8'&&manifest.reviewStatus==='approved','Not approved for this operation');
 assert(validSha(manifest.beforeSha256)&&validSha(manifest.afterSha256)&&manifest.beforeSha256!==manifest.afterSha256,'Invalid release digests');
 const before=await store.get(key);
 assert(before?.text,'Missing live index');
 const hash=sha(before.text);
 assert(hash===manifest.beforeSha256,'Live episode index no longer matches review');
 const next=planWatchEnable(before.text);
 assert(sha(next)===manifest.afterSha256,'Derived index differs from reviewed index');
 assert(allowPublish,'Publishing safeguard disabled');
 const backup='data/__littlefox-sync/backups/three-kingdoms-watch-07-08/'+hash+'.json';
 const currentBackup=await store.get(backup);
 if(!currentBackup)await store.put(backup,before.text,{'If-None-Match':'*'},'application/json; charset=utf-8');
 assert((await store.get(backup))?.text===before.text,'Backed-up index does not match');
 const [head,current]=await Promise.all([store.head(key),store.get(key)]);
 assert(current?.text===before.text,'Episode index changed during review');
 let condition;
 if(current.etag&&/^"[^"]+"$/.test(current.etag)&&head?.etag===current.etag)condition={'If-Match':current.etag};
 else if(current.lastModified&&head?.lastModified===current.lastModified&&Number.isFinite(Date.parse(current.lastModified))&&Date.parse(current.lastModified)<Date.now()-2000)condition={'If-Unmodified-Since':current.lastModified};
 assert(condition,'No safe conditional index write available');
 await store.put(key,next,condition,'application/json; charset=utf-8');
 assert((await store.get(key))?.text===next,'Published index does not match reviewed result');
 return {status:'watch_enabled_verified',seriesId:'three-kingdoms',episodeIds:[7,8],key,backup,beforeSha256:hash,afterSha256:sha(next)};
}

export async function runWatchEnable(env=process.env){
 const reportFile='/tmp/littlefox-v2-publish-report.json';
 try{
  const manifest=JSON.parse(await readFile(requestPath,'utf8'));
  const {buildStore}=await import('./publish-subtitle-timeline.mjs');
  const report=await applyWatchEnable({manifest,store:await buildStore(env),allowPublish:env.LF_ALLOW_PUBLISH==='1'});
  await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
  console.log('LF_WATCH_ENABLE '+JSON.stringify(report));
 }catch(e){
  const error=String(e?.message??'Unknown failure').replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,300);
  await writeFile(reportFile,JSON.stringify({status:'failed',error},null,2)+'\n');
  throw Error(error);
 }
}
