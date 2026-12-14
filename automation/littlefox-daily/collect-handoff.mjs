import fs from 'node:fs/promises';
import path from 'node:path';
import {chinaDate,makeR2,scheduleReleases,nextIdFromEpisodes,resolveOfficialSeriesEpisode,parseCaptions,textParagraphs,textPageShape,ORIGINAL_TEXT} from './core.mjs';
const d=chinaDate(),out=`automation/littlefox-daily/inbox/${d.date}.json`;
const privateOut='/tmp/littlefox-source-'+d.date+'.json';
const result={schemaVersion:2,date:d.date,status:'checking',workflowRunId:process.env.GITHUB_RUN_ID||null,privateArtifactName:'littlefox-source-'+(process.env.GITHUB_RUN_ID||'local'),items:[],errors:[]};
const sources={schemaVersion:1,date:d.date,items:[]};
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Official HTTP '+r.status);return r;};
try{
 const store=await makeR2(process.env,fetch);
 const index=await store.get('data/series-list.json');if(!index)throw Error('Missing R2 series-list.json');
 const series=JSON.parse(index);
 const schedule=await(await get(`https://res.littlefox.com/en/forum/publishing_schedule/${d.yearMonth}`)).text();
 const allReleases=scheduleReleases(schedule,d,series);
 const onlySeries=String(process.env.LF_ONLY_SERIES||'').trim();
 const releases=onlySeries?allReleases.filter(x=>x.seriesId===onlySeries):allReleases;
 if(onlySeries&&releases.length!==1)throw Error(`LF_ONLY_SERIES=${onlySeries} expected exactly one calendar release; found ${releases.length}`);
 for(const calendarRelease of releases){
  const item={seriesId:calendarRelease.seriesId,calendarEpisodeNumber:calendarRelease.calendarEpisodeNumber,calendarKeyword:calendarRelease.calendarKeyword,title:calendarRelease.title,level:calendarRelease.level,status:'checking'};
  result.items.push(item);
  try{
   // Confirm the official public catalog identity and existing R2 anchor.
   // No player or HLS access is necessary for non-video materials.
   const old=await store.get(`data/${calendarRelease.seriesId}/episodes.json`);if(!old)throw Error('R2 episode index missing');
   const episodes=JSON.parse(old);
   const official=await resolveOfficialSeriesEpisode(calendarRelease,fetch);
   const release={...calendarRelease,seriesEpisodeNumber:official.seriesEpisodeNumber};
   const id=official.contentId;
   item.episodeNumber=release.seriesEpisodeNumber;item.contentId=id;
   if(!/^C\d{7}$/.test(id||''))throw Error('Official catalog C-ID missing');
   const existing=episodes.filter(e=>Number(e.episodeId)===release.seriesEpisodeNumber||e.sourceContentId===id||e.storyBook?.contentId===id);
   if(existing.length){
     if(existing.length!==1||Number(existing[0].episodeId)!==release.seriesEpisodeNumber||(existing[0].sourceContentId||existing[0].storyBook?.contentId)!==id)throw Error('R2 episode/C-ID conflict');
     item.status='already_published';item.videoStatus=existing[0].video?.hlsUrl?'available':'awaiting_user_video';continue;
   }
   const maxEpisode=Math.max(0,...episodes.map(e=>Number(e.episodeId)||0));
   if(release.seriesEpisodeNumber!==maxEpisode+1)throw Error('R2 sequence gap; do not skip episodes');
   if(nextIdFromEpisodes(episodes,release.seriesEpisodeNumber)!==id)throw Error('Official catalog C-ID differs from R2 sequential anchor');
   item.contentIdVerified=true;item.videoStatus='awaiting_user_video';
   item.storybook=`https://res.littlefox.com/en/supplement/load_pdf/${id}`;
   const pdf=await fetch(item.storybook,{method:'HEAD',signal:AbortSignal.timeout(20000)});
   if(!pdf.ok&&pdf.status!==405)throw Error('Storybook HTTP '+pdf.status);
   item.caption=`https://cdn.littlefox.com/contents/caption/${id}.xml`;
   const cues=parseCaptions(await(await get(item.caption)).text());
   if(cues.length<3)throw Error('Caption missing');item.captionCueCount=cues.length;
   item.textOriginal=ORIGINAL_TEXT(id);
   const orgHtml=await(await get(item.textOriginal)).text();
   let paragraphs;
   try { paragraphs=textParagraphs(orgHtml); }
   catch (e) { throw Error('English Text parser error: '+String(e.message||e)+'; orgShape='+textPageShape(orgHtml)); }
   if(paragraphs.length<3)throw Error('Official English Text paragraphs unavailable; orgShape='+textPageShape(orgHtml));
   // Only verified English is required. No translated text is fetched or aligned.
   item.paragraphCount=paragraphs.length;
   item.status='ready_for_chatgpt';
   // Full source paragraphs are ONLY in the ephemeral GitHub Actions artifact,
   // NEVER added to the public repository or printed into workflow logs.
   sources.items.push({seriesId:release.seriesId,episodeNumber:release.seriesEpisodeNumber,calendarEpisodeNumber:release.calendarEpisodeNumber,calendarKeyword:release.calendarKeyword,publicationBlockedBySequenceGap:item.publicationBlockedBySequenceGap||false,r2LatestEpisodeNumber:item.r2LatestEpisodeNumber??null,missingEpisodeNumbers:item.missingEpisodeNumbers||[],contentId:id,title:release.title,level:release.level,releaseDate:d.date,officialSourceUrls:{textOriginal:item.textOriginal,caption:item.caption,storybook:item.storybook},paragraphs,captionCues:cues,verification:{officialCatalogMatched:true,officialTitle:release.title,captionCueCount:cues.length,paragraphCount:paragraphs.length,textLanguage:'en',storybookHeadStatus:pdf.status},videoStatus:'awaiting_user_video',status:'ready_for_chatgpt'});
   item.sourceArtifact=true;
  }catch(e){item.status='blocked';item.error=String(e.message||e).slice(0,1200);}
 }
 result.status=releases.length?'checked':'no_release_detected';
}catch(e){result.status='blocked';result.errors.push(String(e.message||e).slice(0,300));}
// The artifact is uploaded separately by Actions and kept for one day.
await fs.writeFile(privateOut,JSON.stringify(sources,null,2)+'\n');
await fs.mkdir(path.dirname(out),{recursive:true});
await fs.writeFile(out,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({status:result.status,items:result.items.length,ready:sources.items.length,errors:result.errors,privateArtifactName:result.privateArtifactName}));
if(result.status==='blocked')process.exitCode=1;
