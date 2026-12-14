import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {parseCaptions} from './core.mjs';
import {isReviewedDefaultHls} from './three-kingdoms-subtitle-routing.mjs';
import {deriveTimedTrack,serializeTimedVtt} from './subtitle-timeline.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const hashOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const cidOk=s=>typeof s==='string'&&/^C\d{7}$/.test(s);
const reportFile='/tmp/littlefox-v2-publish-report.json';
const idFields=['fc_id','officialAssetSha256','activeAssetSha256','title_time','play_time','play_subtime','cut_start'];
function contextFrom(m){
 assert(m?.schemaVersion===1&&m.mode==='littlefox_subtitle_timeline_v1'&&m.reviewStatus==='approved'&&
  m.publicationAuthorized===true&&m.clientTiming==='vtt_video_time_without_automatic_offset'&&cidOk(m.fc_id)&&
  /^[a-z0-9][a-z0-9-]{0,99}$/.test(m.seriesId??'')&&Number.isSafeInteger(m.episodeNumber)&&m.episodeNumber>=1&&
  m.episodeNumber<=99999,'Invalid reviewed subtitle request');
 const direct=m.timingPolicy==='official_episode_offset_v1';
 assert(m.timingPolicy===undefined||direct,'Unsupported subtitle timing policy');
 assert(m.captionTextPolicy===undefined||m.captionTextPolicy==='lf_markers_v1','Unsupported caption text policy');
 if(direct){
  const source=m.officialTiming;
  assert(m.authorizationPolicy==='owner_approved_official_offset_20261214'&&m.captionTextPolicy==='lf_markers_v1'&&m.cut_start==='0'&&m.trimApproval==null,'Direct offset must have owner authorization and the full-video formula');
  assert(source?.source==='official_contents_info'&&source.fc_id===m.fc_id&&['title_time','play_time','play_subtime'].every(k=>typeof source[k]==='string'&&source[k]===m[k]),'Official per-episode timing is required');
  assert([m.activeAssetSha256,m.previousVttSha256,m.targetVttSha256,m.xmlSha256].every(hashOk),'Missing source, baseline or target hash');
 }else{
 assert(idFields.slice(1,3).every(k=>hashOk(m[k]))&&hashOk(m.previousVttSha256)&&hashOk(m.targetVttSha256)&&hashOk(m.xmlSha256),'Missing exact SHA256 pins');
 assert(m.playbackReview?.method==='actual_platform_audio_three_points'&&m.playbackReview?.samples?.length===3&&
  m.playbackReview.samples.every((s,i)=>s.position===['start','middle','end'][i]&&s.result==='matched'&&
   Number.isFinite(s.videoSeconds)&&s.videoSeconds>=0&&(i===0||s.videoSeconds>m.playbackReview.samples[i-1].videoSeconds)),'Missing three actual playback checks');
 const trim=m.cut_start==='0'?null:m.trimApproval;
 assert(trim===null?(m.officialAssetSha256===m.activeAssetSha256):
  trim?.kind==='exact_authorized_trim'&&trim.fc_id===m.fc_id&&trim.sourceAssetSha256===m.officialAssetSha256&&
  trim.targetAssetSha256===m.activeAssetSha256&&trim.cut_start===m.cut_start&&trim.reviewStatus==='verified'&&m.officialAssetSha256!==m.activeAssetSha256,
  'Unmatched or undocumented playback asset');
 }
 assert(!Object.keys(m).some(k=>/url|token|password|secret/i.test(k)),'Do not put URLs or credentials in review manifests');
 return {...Object.fromEntries(idFields.map(k=>[k,m[k]])),timingPolicy:direct?'official_episode_offset_v1':'verified_playback_asset'};
}
export async function applySubtitleTimeline({m,store,http=fetch,publish=false,allowPublish=false,now=new Date()}){
 const ctx=contextFrom(m), base='data/'+m.seriesId+'/', file=String(m.episodeNumber).padStart(3,'0')+'.vtt', key=base+'subtitles/'+file;
 const episodeIndex=await store.get(base+'episodes.json');
 assert(episodeIndex,'Existing episode index required');
 const index=JSON.parse(episodeIndex.text);
 const hits=index.filter(x=>Number(x.episodeId)===m.episodeNumber||x.sourceContentId===m.fc_id||x.storyBook?.contentId===m.fc_id);
 assert(hits.length===1&&Number(hits[0].episodeId)===m.episodeNumber&&(hits[0].sourceContentId||hits[0].storyBook?.contentId)===m.fc_id&&
  (!hits[0].sourceContentId||!hits[0].storyBook?.contentId||hits[0].sourceContentId===hits[0].storyBook.contentId),'Episode identity conflict');
 const episode=hits[0];
 if(ctx.timingPolicy==='official_episode_offset_v1')assert(!episode.subtitleTracks?.englishChinese&&!episode.subtitleTracks?.chinese,'Existing bilingual tracks require a coordinated timeline update');
 assert(isReviewedDefaultHls(m,episode,ctx.timingPolicy==='official_episode_offset_v1')&&
  sha(new URL(episode.video.hlsUrl).href)===m.activeAssetSha256,'Target is not the reviewed HLS/VTT pair');
 // Official native Caption XML is public. Only its known host and exact C-ID may be fetched.
 const raw=await http('https://cdn.littlefox.com/contents/caption/'+m.fc_id+'.xml',{redirect:'error',signal:AbortSignal.timeout(18000)});
 assert(raw.ok,'Official Caption XML unavailable');const xml=await raw.text();assert(sha(xml)===m.xmlSha256,'Official XML changed');
 assert(/<StartMilliseconds>\s*\d+\s*<\/StartMilliseconds>/i.test(xml),'Output must derive from a millisecond XML track');
 const work=deriveTimedTrack({rawXml:xml,context:ctx,parseOfficialXML:x=>parseCaptions(x).map(c=>({startMs:Math.round(c.start*1000),endMs:Math.round(c.end*1000),text:c.text}))});
 const vtt=serializeTimedVtt(work.cues,{legacyMarkers:m.captionTextPolicy===undefined});assert(sha(vtt)===m.targetVttSha256,'Candidate does not match reviewed VTT');
 const before=await store.get(key);assert(before,'Current VTT missing');
 const output={seriesId:m.seriesId,episodeId:m.episodeNumber,contentId:m.fc_id,key,subtitleSha256:m.targetVttSha256,originalXmlSha256:m.xmlSha256,offsetSeconds:work.record.offsetSeconds,cueCount:work.cues.length,timingPolicy:ctx.timingPolicy};
 if(sha(before.text)===m.targetVttSha256)return {...output,status:'subtitle_already_aligned_verified'};
 assert(sha(before.text)===m.previousVttSha256,'Existing VTT changed outside the review');
 if(!publish)return {...output,status:'subtitle_timeline_dry_run_passed'};
 assert(allowPublish,'Publishing safeguard disabled');
 const head=await store.head(key);
 const fresh=await store.get(key);
 assert(fresh?.text===before.text,'Existing VTT changed during publish');
 assert((await store.get(base+'episodes.json'))?.text===episodeIndex.text,'Playback configuration changed during publish');
 let condition;
 const got=fresh.etag;
 if(got&&/^"[^"]+"$/.test(got)&&head?.etag===got) condition={'If-Match':got};
 else if(fresh.lastModified&&head?.lastModified===fresh.lastModified&&Number.isFinite(Date.parse(fresh.lastModified))&&
         Date.parse(fresh.lastModified)<now.getTime()-2000) condition={'If-Unmodified-Since':fresh.lastModified};
 assert(condition,'No safe conditional R2 write available');
 const backup='data/__littlefox-sync/subtitle-timeline-backups/'+m.seriesId+'/'+m.fc_id+'/'+m.previousVttSha256+'.vtt';
 let saved=await store.get(backup);
 if(!saved){await store.put(backup,before.text,{'If-None-Match':'*'});saved=await store.get(backup);}
 assert(saved?.text===before.text,'Original VTT backup readback failed');
 await store.put(key,vtt,condition);
 assert((await store.get(key))?.text===vtt,'New VTT readback failed');
 assert((await store.get(base+'episodes.json'))?.text===episodeIndex.text,'Episode index changed during readback');
 return {...output,status:'subtitle_timeline_published_verified',backup};
}
export async function buildStore(env){
 for(const k of ['R2_ENDPOINT','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])assert(env[k],'R2 credentials not configured');
 const {AwsClient}=await import('aws4fetch');
 const client=new AwsClient({accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
 const root=env.R2_ENDPOINT.replace(/\/+$/,'')+'/'+encodeURIComponent(env.R2_BUCKET)+'/';
 async function call(key,method,body,headers={}){
  assert(key.startsWith('data/')&&!key.includes('..'),'Unexpected R2 key');
  const r=await client.fetch(root+key.split('/').map(encodeURIComponent).join('/'),{method,body,headers,redirect:'error',signal:AbortSignal.timeout(22000)});
  if(r.status===404&&method!=='PUT')return null;
  assert(r.ok,'R2 '+method+' failed: '+r.status);
  return {text:method==='GET'?await r.text():null,etag:r.headers.get('etag'),lastModified:r.headers.get('last-modified')};
 }
 return {get:k=>call(k,'GET'),head:k=>call(k,'HEAD'),put:(k,b,h,type='text/vtt; charset=utf-8')=>call(k,'PUT',b,{'Content-Type':type,...h})};
}
export async function publishReviewedSubtitleRequest({id,publish,env=process.env}){
 const report={contentId:id,requestedPublish:publish,status:'checking',checkedAt:new Date().toISOString()};
 try{
  assert(cidOk(id),'Invalid subtitle C-ID');
  const m=JSON.parse(await readFile('automation/littlefox-daily/subtitle-supplements/'+id+'.json','utf8'));assert(m.fc_id===id,'Subtitle file identity mismatch');
  const store=await buildStore(env);
  Object.assign(report,await applySubtitleTimeline({m,store,publish,allowPublish:env.LF_ALLOW_PUBLISH==='1'}));
  await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');console.log('LF_SUBTITLE_TIMELINE '+JSON.stringify(report));
 }catch(e){
  const s=String(e?.message||'Error');report.status='failed';report.error=s.replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,400);
  await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');throw new Error(report.error);
 }
}

/** Batch is bounded and validates its whole reviewed manifest set before its first write. */
export async function applySubtitleTimelineBatch({manifests,store,http=fetch,publish=false,allowPublish=false}){
 assert(Array.isArray(manifests)&&manifests.length>=2&&manifests.length<=16,'Invalid subtitle batch size');
 const ids=new Set(),keys=new Set();
 for(const m of manifests){
  contextFrom(m);
  const target=m.seriesId+'/'+m.episodeNumber;
  assert(m.captionTextPolicy==='lf_markers_v1'&&m.replaceLegacyMarkers!==true,'Batch requires new marker-clean reviewed subtitle requests');
  assert(!ids.has(m.fc_id)&&!keys.has(target),'Duplicate C-ID or subtitle target in batch');
  ids.add(m.fc_id);keys.add(target);
 }
 if(publish)assert(allowPublish,'Publishing safeguard disabled');
 const results=[];
 for(const m of manifests){
  try{results.push(await applySubtitleTimeline({m,store,http,publish,allowPublish}));}
  catch(e){results.push({seriesId:m.seriesId,episodeId:m.episodeNumber,contentId:m.fc_id,status:'failed',error:String(e?.message||'Error').replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,400)});}
 }
 return results;
}
export async function publishReviewedSubtitleBatch({ids,env=process.env}){
 const report={mode:'subtitle_timeline_batch',requestedPublish:true,checkedAt:new Date().toISOString(),status:'checking',items:[]};
 try{
  assert(Array.isArray(ids)&&ids.length>=2&&ids.length<=16&&new Set(ids).size===ids.length&&ids.every(cidOk),'Invalid batch C-IDs');
  const manifests=await Promise.all(ids.map(async id=>{
   const m=JSON.parse(await readFile('automation/littlefox-daily/subtitle-supplements/'+id+'.json','utf8'));
   assert(m.fc_id===id,'Subtitle file identity mismatch');return m;
  }));
  const store=await buildStore(env);
  report.items=await applySubtitleTimelineBatch({manifests,store,publish:true,allowPublish:env.LF_ALLOW_PUBLISH==='1'});
  const n=report.items.filter(i=>i.status==='failed').length;
  report.status=n===0?'subtitle_timeline_batch_verified':n===report.items.length?'failed':'subtitle_timeline_batch_partial';
 }catch(e){report.status='failed';report.error=String(e?.message||'Error').replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,400);}
 await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
 console.log('LF_SUBTITLE_TIMELINE_BATCH '+JSON.stringify(report));
 if(report.status!=='subtitle_timeline_batch_verified')throw Error(report.error||'Some independently recorded subtitle items failed');
}


