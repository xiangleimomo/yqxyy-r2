import { SONG_MODE, songScope, prepareSongRead } from './song-read.mjs';
/**
 * Little Fox outbox publisher: GitHub Actions only. NO AI inference/API.
 * Supports dry-run first, guarded opt-in publish, R2 backups and readback.
 */
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {makeR2,resolveOfficialSeriesEpisode,parseCaptions,textParagraphs,bilingualTextParagraphs,ORIGINAL_TEXT,TRANSLATED_TEXT,checkQuiz,prepareUpdate} from './core.mjs';
import {isDeferredCourse,reviewedOfficialQuiz,publishVideoSupplement} from './deferred-media.mjs';

const checkedPath='automation/littlefox-daily/publish-request.json';
let req;
if(process.env.GITHUB_EVENT_NAME==='push'){
  const event=JSON.parse(await fs.readFile(process.env.GITHUB_EVENT_PATH,'utf8'));
  const changed=execFileSync('git',['diff','--name-status',event.before,event.after],{encoding:'utf8'})
    .trim().split('\n').filter(Boolean).map(line=>{const [change,path]=line.split('\t');return {change,path};});
  const batchRetry=/^automation\/littlefox-daily\/bilingual-batch-retries\/(\d{8,16})(?:-([2-9]))?\.json$/;
  if(changed.some(x=>batchRetry.test(x.path))){
    if(changed.length!==1||changed[0].change!=='A')throw Error('Batch retry requires one new standalone request');
    const runId=changed[0].path.match(batchRetry)[1];
    const {reviewedBilingualRetryIds}=await import('./bilingual-batch-retry.mjs');
    const ids=await reviewedBilingualRetryIds({runId,path:changed[0].path});
    const {publishReviewedBilingualBatch}=await import('./publish-bilingual-subtitle.mjs');
    await publishReviewedBilingualBatch({ids});
    process.exit(0);
  }
  const watchPath='automation/littlefox-daily/watch-supplements/three-kingdoms-07-08.json';
  if(changed.some(x=>x.path===watchPath)){
    if(changed.length!==1||changed[0].change!=='A')throw Error('Watch enable requires a single new approved manifest and no other changes');
    const {runWatchEnable}=await import('./publish-three-kingdoms-watch.mjs');
    await runWatchEnable();
    process.exit(0);
  }
  const touched=changed.filter(x=>/^automation\/littlefox-daily\/(outbox|video-supplements|subtitle-supplements|bilingual-supplements)\/C\d{7}\.json$/.test(x.path));
  if(touched.length>1){
    const oneType=(s)=>touched.every(x=>x.change==='A'&&x.path.startsWith('automation/littlefox-daily/'+s+'/'));
    if(touched.length>16||changed.length!==touched.length||(!oneType('subtitle-supplements')&&!oneType('bilingual-supplements')))throw Error('Batch accepts only new reviewed manifests of one subtitle type and no other changes');
    const ids=touched.map(x=>x.path.match(/(C[0-9]{7})[.]json$/)[1]);
    if(oneType('bilingual-supplements')){
      const {publishReviewedBilingualBatch}=await import('./publish-bilingual-subtitle.mjs');
      await publishReviewedBilingualBatch({ids});
    }else{
      const {publishReviewedSubtitleBatch}=await import('./publish-subtitle-timeline.mjs');
      await publishReviewedSubtitleBatch({ids});
    }
    process.exit(0);
  }
  if(touched.length){
    if(touched.length!==1||changed.some(x=>x.path===checkedPath))throw Error('Only one reviewed content operation per run');
    const t=touched[0],contentId=t.path.match(/(C\d{7})\.json$/)[1];
    if(!['A','M'].includes(t.change))throw Error('Deletion or rename is not a publish request');
    const supplementVideo=t.path.includes('/video-supplements/');
    const subtitleTimeline=t.path.includes('/subtitle-supplements/');
    const bilingualSubtitle=t.path.includes('/bilingual-supplements/');
    let reviewedMarkerCleanup=false;
    if(subtitleTimeline&&t.change==='M'){
      const next=JSON.parse(await fs.readFile(t.path,'utf8'));
      if(next.replaceLegacyMarkers===true){
        const previous=JSON.parse(execFileSync('git',['show',event.before+':'+t.path],{encoding:'utf8'}));
        const stable=['schemaVersion','mode','seriesId','episodeNumber','fc_id','title_time','play_time','play_subtime','cut_start','activeAssetSha256','officialAssetSha256','xmlSha256','clientTiming','playbackReview'];
        reviewedMarkerCleanup=previous.captionTextPolicy===undefined&&next.captionTextPolicy==='lf_markers_v1'&&
          next.previousVttSha256===previous.targetVttSha256&&next.targetVttSha256!==previous.targetVttSha256&&
          stable.every(k=>JSON.stringify(previous[k])===JSON.stringify(next[k]));
        if(!reviewedMarkerCleanup)throw Error('Marker cleanup must preserve the already-reviewed playback timing and prior hash');
      }
    }
    let reviewedBilingualRetry=false,reviewedBoundaryCorrection=false;
    if(bilingualSubtitle&&t.change==='M'){
      const next=JSON.parse(await fs.readFile(t.path,'utf8'));
      if(next.cueBoundaryCorrection!==undefined){
        if(changed.length!==1)throw Error('Boundary correction requires one reviewed manifest and no other changes');
        const previous=JSON.parse(execFileSync('git',['show',event.before+':'+t.path],{encoding:'utf8'}));
        const {matchesReviewedBoundaryCorrection}=await import('./publish-bilingual-subtitle.mjs');
        reviewedBoundaryCorrection=next.fc_id===contentId&&matchesReviewedBoundaryCorrection(previous,next);
        if(!reviewedBoundaryCorrection)throw Error('Boundary correction must preserve the source, timing, policy and prior track hashes');
      }
      if(next.retryOfRunId!==undefined){
        if(!/^\d{8,16}$/.test(next.retryOfRunId))throw Error('Invalid failed bilingual run ID');
        const previous=JSON.parse(execFileSync('git',['show',event.before+':'+t.path],{encoding:'utf8'}));
        const report=JSON.parse(await fs.readFile('automation/littlefox-daily/publish-reports/'+next.retryOfRunId+'.json','utf8'));
        const {retryOfRunId,...stable}=next;
        reviewedBilingualRetry=previous.retryOfRunId===undefined&&JSON.stringify(stable)===JSON.stringify(previous)&&
          report.contentId===contentId&&report.status==='failed'&&report.requestedPublish===true&&report.error==='No safe conditional index write available';
        if(!reviewedBilingualRetry)throw Error('Only the identical bilingual request may retry a guarded conditional-binding failure');
      }
    }
    req={mode:'reviewed_littlefox_v2',contentId,publish:reviewedBoundaryCorrection||reviewedBilingualRetry||reviewedMarkerCleanup||supplementVideo||t.change==='A',supplementVideo,...(subtitleTimeline?{subtitleTimeline:true}:{}),...(bilingualSubtitle?{bilingualSubtitle:true}:{})};
  }else if(!changed.some(x=>x.path===checkedPath))throw Error('No reviewed content operation in push');
}else if(process.env.LF_REQUEST_MODE&&process.env.LF_REQUEST_MODE!=='legacy_request'){
  if(!['course','video_supplement','subtitle_timeline','bilingual_subtitle'].includes(process.env.LF_REQUEST_MODE))throw Error('Unknown manual operation');
  req={mode:'reviewed_littlefox_v2',contentId:process.env.LF_CONTENT_ID,publish:process.env.LF_REQUEST_PUBLISH==='true',supplementVideo:process.env.LF_REQUEST_MODE==='video_supplement',...(process.env.LF_REQUEST_MODE==='subtitle_timeline'?{subtitleTimeline:true}:{}),...(process.env.LF_REQUEST_MODE==='bilingual_subtitle'?{bilingualSubtitle:true}:{})};
}
req=req||JSON.parse(await fs.readFile(checkedPath,'utf8'));
if(req.mode!=='reviewed_littlefox_v2'||!/^C\d{7}$/.test(req.contentId||'')||typeof req.publish!=='boolean')throw Error('Invalid release request');
const id=req.contentId;
if(req.bilingualSubtitle===true){
  if(req.supplementVideo||req.subtitleTimeline||req.forceRepublish||req.repairVideo||req.repairStorybookIndex)throw Error('Bilingual subtitles must be a standalone content operation');
  const {publishReviewedBilingual}=await import('./publish-bilingual-subtitle.mjs');
  await publishReviewedBilingual({id,publish:req.publish});
  process.exit(0);
}
if(req.subtitleTimeline===true){
  if(req.supplementVideo||req.forceRepublish||req.repairVideo||req.repairStorybookIndex)throw Error('Subtitle timing must be a standalone content operation');
  const {publishReviewedSubtitleRequest}=await import('./publish-subtitle-timeline.mjs');
  await publishReviewedSubtitleRequest({id,publish:req.publish});
  process.exit(0);
}
const sourceFile='automation/littlefox-daily/outbox/'+id+'.json';
const out=JSON.parse(await fs.readFile(sourceFile,'utf8'));
if(out.schemaVersion!==1||out.contentId!==id||out.reviewStatus!=='approved'||out.status!=='ready_for_publish')throw Error('Not an approved V2 outbox');
if(!/^[a-z0-9-]+$/.test(out.seriesId||'')||!Number.isSafeInteger(out.episodeNumber)||out.episodeNumber<1||Number(out.level)<0)throw Error('Invalid series, level or episode');
if(typeof out.title!=='string'||out.title.length<3)throw Error('Missing verified title');
const want={textOriginal:ORIGINAL_TEXT(id),caption:'https://cdn.littlefox.com/contents/caption/'+id+'.xml',storybook:'https://res.littlefox.com/en/supplement/load_pdf/'+id};
const song=out.coursePolicy===SONG_MODE;
if(song){
  if(req.forceRepublish||req.repairVideo||req.recoverBackupKey||req.metadataRepair||req.repairPdf||req.repairStorybook||req.pdfOnly||req.moduleRepair||req.applyMetadata||req.quizOnly||req.bookOnly||req.videoOnly||req.repairMetadata)throw Error('Song mode is append-only');
  // Reject unknown request controls so another maintenance branch cannot run for a song.
  if((Object.hasOwn(req,'supplementVideo')&&typeof req.supplementVideo!=='boolean')||Object.keys(req).some(k=>!['mode','contentId','publish','supplementVideo'].includes(k)))throw Error('Unexpected song publication request option');
  songScope(out,id);
}else{
for(const [key,url] of Object.entries(want))if(out.officialSourceUrls?.[key]!==url)throw Error('Official URL does not match '+key);
if(!Object.values(['englishText','storybook','subtitleXml','episodeTitleMatched']).every(k=>out.sourceVerification?.[k]===true))throw Error('Source verification flags missing');
 }
const report={contentId:id,seriesId:out.seriesId,episodeNumber:out.episodeNumber,requestedPublish:req.publish,checkedAt:new Date().toISOString(),status:'checking',stages:[]};
const step=(name,details={})=>report.stages.push({name,...details});
const get=async(url,opts={})=>{const r=await fetch(url,{...opts,signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('Official '+new URL(url).hostname+' HTTP '+r.status);return r;};

const verifyOfficialPdfHeader=async()=>{
  const response=await get(want.storybook,{headers:{Range:'bytes=0-1023'}});
  if(![200,206].includes(response.status))throw Error('Storybook not downloadable as PDF');
  if(!response.body)throw Error('Official Storybook PDF body absent');
  const reader=response.body.getReader();
  let bytes=new Uint8Array(0);
  try{
    while(bytes.length<5){
      const {value,done}=await reader.read();
      if(done)break;
      const next=new Uint8Array(bytes.length+value.length);
      next.set(bytes);next.set(value,bytes.length);bytes=next;
    }
  }finally{await reader.cancel().catch(()=>{});}
  if(new TextDecoder().decode(bytes.slice(0,1024)).indexOf('%PDF-')<0)
    throw Error('Official Storybook returned no PDF header');
  return {status:response.status,verification:'pdf-header-v2'};
};
const episodePdfRow=(ep,series)=>({
  seriesId:out.seriesId,episodeId:out.episodeNumber,contentId:id,
  title:ep.title,titleZh:ep.titleZh||'',level:series.level??out.level,
  coverUrl:series.coverImage||series.coverUrl||'',
  pdfUrl:want.storybook,availability:'pdf',verification:'pdf-header-v2'
});
const checkPdfIndex=(index)=>{
  if(!Array.isArray(index))throw Error('Invalid R2 episode-PDF index');
  const conflicts=index.filter(x=>
    (x.seriesId===out.seriesId&&Number(x.episodeId)===out.episodeNumber)||
    (x.seriesId===out.seriesId&&x.contentId===id));
  if(conflicts.length>1)throw Error('Duplicate episode-PDF catalog entries');
  if(conflicts.length===1&&
    (conflicts[0].seriesId!==out.seriesId||
      Number(conflicts[0].episodeId)!==out.episodeNumber||
      conflicts[0].contentId!==id||
      conflicts[0].pdfUrl!==want.storybook))
    throw Error('Episode-PDF catalog conflict; refusing to overwrite');
  return conflicts[0]||null;
};
try{
  const store=await makeR2(process.env,fetch);
  const base='data/'+out.seriesId+'/';
  const mustRead=async key=>{const val=await store.get(key);if(val===null)throw Error('Missing R2 '+key);return JSON.parse(val)};
  const episodeIndexRaw=await store.get(base+'episodes.json');
  let episodes;
  try { episodes=episodeIndexRaw===null?[]:JSON.parse(episodeIndexRaw); }
  catch(parseError){
    // An earlier video-only repair accidentally appended a literal escaped
    // newline to JSON. Recover only from an explicitly selected R2 backup.
    const key=req.recoverBackupKey;
    if(!(req.repairVideo===true||req.forceRepublish===true)||typeof key!=='string'||
       !key.startsWith('data/__littlefox-sync/backups/video-repair-'+id+'-')||
       !key.endsWith('/'+out.seriesId+'/episodes.json')||key.includes('..'))
      throw Error('R2 episode index invalid; explicit trusted backup key required');
    const saved=await store.get(key);
    if(saved===null)throw Error('Requested R2 recovery backup missing');
    episodes=JSON.parse(saved);
    if(!Array.isArray(episodes)||!episodes.some(e=>Number(e.episodeId)===out.episodeNumber&&
       (e.sourceContentId||e.storyBook?.contentId)===id))throw Error('Recovery backup missing matching C ID');
    step('r2_recovered_from_verified_backup',{key});
  }
  if(!Array.isArray(episodes))throw Error('Invalid R2 episode index');
  const existingMatches=episodes.map((e,i)=>({e,i})).filter(({e})=>Number(e.episodeId)===out.episodeNumber||e.sourceContentId===id||e.storyBook?.contentId===id);
  step('r2_real_state_checked',{episodeIndexExists:episodeIndexRaw!==null,existingEpisodes:episodes.length,latestEpisode:episodes.reduce((best,e)=>Number(e.episodeId)>Number(best?.episodeId||0)?{episodeId:Number(e.episodeId),title:e.title||null,contentId:e.sourceContentId||e.storyBook?.contentId||null}:best,null),targetExists:existingMatches.length>0,matchingEntries:existingMatches.map(({e})=>({episodeId:Number(e.episodeId),title:e.title||null,contentId:e.sourceContentId||e.storyBook?.contentId||null}))});
  if(req.supplementVideo===true){
    if(req.forceRepublish||req.repairVideo||req.repairStorybookIndex)throw Error('Video supplement must be a separate operation');
    const supplement=JSON.parse(await fs.readFile('automation/littlefox-daily/video-supplements/'+id+'.json','utf8'));
    const result=await publishVideoSupplement({store,target:base+'episodes.json',originalRaw:episodeIndexRaw,supplement,out,publish:req.publish,allowPublish:process.env.LF_ALLOW_PUBLISH==='1'});
    report.status=result.status;
    step('user_authorized_video_only',{changedObjects:result.changedObjects,backup:result.backup||null});
  }else if(req.repairStorybookIndex===true){
    if(req.publish!==true||req.forceRepublish===true||req.repairVideo===true)
      throw Error('Storybook index repair requires explicit publish true and no other repair mode');
    if(existingMatches.length!==1||Number(existingMatches[0].e.episodeId)!==out.episodeNumber||
       (existingMatches[0].e.sourceContentId||existingMatches[0].e.storyBook?.contentId)!==id)
      throw Error('Target episode/C-ID not uniquely published; refusing Storybook repair');
    const ep=existingMatches[0].e;
    if(ep.storyBook?.contentId!==id||ep.storyBook?.bookId!=='littlefox-'+id.toLowerCase()||
       ep.storyBook?.pdfUrl!==want.storybook||ep.storyBook?.availability!=='pdf')
      throw Error('Published episode Storybook metadata mismatch');
    const [series,indexRaw]=await Promise.all([
      mustRead(base+'series.json'),
      store.get('data/littlefox-episode-pdfs.json')
    ]);
    if(indexRaw===null)throw Error('R2 episode-PDF index missing; refusing to create unverified global index');
    const index=JSON.parse(indexRaw);
    const previous=checkPdfIndex(index);
    const pdf=await verifyOfficialPdfHeader();
    step('official_storybook_pdf_header_verified',pdf);
    if(previous?.availability==='pdf'&&previous?.verification==='pdf-header-v2'){
      report.status='storybook_index_already_present';
      step('storybook_catalog_entry_already_present',{contentId:id,episodeNumber:out.episodeNumber});
    }else if(previous){
      throw Error('Storybook catalog existing row needs manual review; refusing overwrite');
    }else{
      if(process.env.LF_ALLOW_PUBLISH!=='1')throw Error('Storybook index repair is not authorized');
      const row=episodePdfRow(ep,series);
      const next=JSON.stringify([...index,row])+'\n';
      const backup='data/__littlefox-sync/backups/storybook-index-'+id+'-'+
        new Date().toISOString().replace(/[:.]/g,'-')+'/littlefox-episode-pdfs.json';
      await store.put(backup,indexRaw);
      if(await store.get(backup)!==indexRaw)throw Error('Storybook index backup readback failed');
      step('storybook_index_backup_verified',{key:backup});
      await store.put('data/littlefox-episode-pdfs.json',next);
      const got=await store.get('data/littlefox-episode-pdfs.json');
      if(got!==next)throw Error('Storybook index write/readback mismatch');
      const verified=JSON.parse(got);
      if(verified.length!==index.length+1||checkPdfIndex(verified)?.availability!=='pdf'||
         verified.slice(0,index.length).some((x,i)=>JSON.stringify(x)!==JSON.stringify(index[i])))
        throw Error('Storybook index post-write integrity validation failed');
      report.status='storybook_index_repaired_verified';
      step('storybook_index_written_and_readback',{contentId:id,episodeNumber:out.episodeNumber,previousRows:index.length,currentRows:verified.length,changedObjects:1});
    }
  }else if(req.repairVideo===true){
    throw Error('Automatic video repair retired; submit an authorized video-supplements request');
  }else if(existingMatches.length&&!req.forceRepublish){
    if(existingMatches.length!==1||Number(existingMatches[0].e.episodeId)!==out.episodeNumber||(existingMatches[0].e.sourceContentId||existingMatches[0].e.storyBook?.contentId)!==id)throw Error('Existing episode/C-ID conflict');
    report.status=existingMatches[0].e.video?.hlsUrl?'already_published':'already_published_video_pending';
    step('duplicate_existing',{reason:'R2 holds matching episode and C ID'});
  }else if(!req.forceRepublish&&out.episodeNumber>Math.max(0,...episodes.map(e=>Number(e.episodeId)||0))+1){
    const latest=Math.max(0,...episodes.map(e=>Number(e.episodeId)||0));
    report.status='blocked_sequence_gap';
    step('r2_sequence_gap',{latestR2Episode:latest,nextExpectedEpisode:latest+1,targetEpisode:out.episodeNumber,missingEpisodeNumbers:Array.from({length:out.episodeNumber-latest-1},(_,i)=>latest+i+1)});
  }else{
    let files, video=null, quizStatus;
    if(song){
      const [seriesList,readings,vocabularies,series,historicalRaw]=await Promise.all([
        mustRead('data/series-list.json'),mustRead(base+'reading-lessons.json'),mustRead(base+'vocabulary.json'),mustRead(base+'series.json'),store.get(base+'historical-episodes.json')
      ]);
      const historical=historicalRaw===null?[]:JSON.parse(historicalRaw);
      if(episodeIndexRaw===null)throw Error('Existing song series episode index missing');
      const prepared=await prepareSongRead({out,id,episodes,historical,series,seriesList,readings,vocabularies,get});
      files=prepared.files;
      step('official_song_read_word_verified',{paragraphs:prepared.paragraphCount,episodeId:prepared.episodeId,video:false,caption:false,pdf:false,quiz:false});
    }else{
    const [seriesList,readings,vocabularies,quizzes,series]=await Promise.all([
      mustRead('data/series-list.json'), mustRead(base+'reading-lessons.json'),
      mustRead(base+'vocabulary.json'),mustRead(base+'quiz.json'),mustRead(base+'series.json')
    ]);
    if(!Array.isArray(seriesList)||!seriesList.some(x=>x.seriesId===out.seriesId))throw Error('Series absent from official R2 series index');
    // Explicit full re-publication is allowed for exactly one verified existing
    // episode. Remove only that entry from the in-memory index so prepareUpdate
    // generates the same episodeId. All other episodes must remain identical.
    if(req.forceRepublish && (!req.publish || existingMatches.length>1 ||
       (existingMatches.length===1 &&
        (Number(existingMatches[0].e.episodeId)!==out.episodeNumber ||
         (existingMatches[0].e.sourceContentId||existingMatches[0].e.storyBook?.contentId)!==id))))
      throw Error('Unsafe target for forced full republish');
    if(req.forceRepublish && episodes.some(e=>Number(e.episodeId)>out.episodeNumber))
      throw Error('Cannot force-republish non-final episode with append-only generator');
    const appendBase=req.forceRepublish?
      episodes.filter(e=>Number(e.episodeId)!==out.episodeNumber):episodes;
    if(Math.max(0,...appendBase.map(e=>Number(e.episodeId)||0))+1!==out.episodeNumber)
      throw Error('R2 episode sequence has gaps; cannot safely republish');
    step('target_mode',{mode:req.forceRepublish?'full_republish':'new_publish',previousEntry:existingMatches.length>0});
    step('r2_current_index_checked',{existingEpisodes:episodes.length});
    const official=await resolveOfficialSeriesEpisode({seriesId:out.seriesId,title:out.title},fetch);
    if(official.contentId!==id||official.seriesEpisodeNumber!==out.episodeNumber)throw Error('Official catalog identity mismatch');
    const deferred=isDeferredCourse(out);
    if(deferred&&(out.coursePolicy!=='official_quiz_deferred_video_v1'||out.publicationAuthorized!==true||out.videoStatus!=='awaiting_user_video'))throw Error('New course requires approved deferred-video policy');
    // No player/HLS resolution. Preserve a previously published video on an explicit legacy republish.
    video=req.forceRepublish?existingMatches[0]?.e?.video?.hlsUrl||null:null;
    step('official_catalog_verified',{contentId:id,episodeNumber:out.episodeNumber,videoStatus:video?'available':'awaiting_user_video'});
    const [er,cr,pdf]=await Promise.all([get(want.textOriginal),get(want.caption),get(want.storybook,{method:'HEAD'})]);
    const [en,xml]=await Promise.all([er.text(),cr.text()]);
    const translationUrl=out.officialSourceUrls?.textTranslation;
    if(translationUrl&&(translationUrl!==TRANSLATED_TEXT(id)||out.sourceVerification?.officialChineseText!==true))
      throw Error('Invalid or unreviewed official translated Read URL');
    const paragraphs=translationUrl?bilingualTextParagraphs(en,await (await get(translationUrl)).text()):textParagraphs(en);
    const cues=parseCaptions(xml);
    if(paragraphs.length<3||cues.length<3)throw Error('Official source lacks sufficient paragraphs or captions');
    if(out.captionMetadata.cueCount!==cues.length)throw Error('XML cue count drifted');
    step('official_text_xml_pdf_verified',{paragraphs:paragraphs.length,cues:cues.length,storybookStatus:pdf.status});
    const transcript=paragraphs.map(p=>p.text.toLowerCase()).join(' ');
    const vocabulary=out.vocabulary||[];
    if(vocabulary.length<6||vocabulary.length>14||vocabulary.some(v=>!v.word||!v.meaningZh||!v.example||!v.exampleZh||!transcript.includes(v.word.toLowerCase())||!Array.isArray(v.paragraphIds)||!v.paragraphIds.some(pid=>paragraphs.some(p=>p.id===pid&&p.text.toLowerCase().includes(v.word.toLowerCase())))))throw Error('Vocabulary source or shape invalid');
    let courseQuiz=null;
    if(deferred){
      ({quiz:courseQuiz,quizStatus}=reviewedOfficialQuiz(out,paragraphs));
    }else{
      const questions=out.quiz?.questions?.map(q=>{
        const p=paragraphs.find(x=>x.id===q.evidence?.paragraphIds?.[0]);
        if(!p||q.evidence?.sourceContentId!==id)throw Error('Quiz evidence paragraph mismatch');
        return {...q,evidence:{...q.evidence,quote:p.text}};
      });
      if(Number(out.level)>=3){
        const errors=checkQuiz({questions},paragraphs,id);
        if(errors.length)throw Error('Legacy Quiz validator: '+errors.join('; '));
        courseQuiz={questions};
      }else if(out.quiz)throw Error('Low-level legacy course must not add Quiz automatically');
    }
    if(!Array.isArray(out.sections)||out.sections.length<2||out.sections.some(s=>!Array.isArray(s.paragraphIds)||!s.paragraphIds.every(pid=>paragraphs.some(p=>p.id===pid))))throw Error('Invalid V2 story sections');
    step('v2_curriculum_and_quiz_checked',{words:vocabulary.length,questions:courseQuiz?.questions?.length||0,quizStatus:quizStatus||'legacy',sections:out.sections.length});
    const release={title:out.title,seriesEpisodeNumber:out.episodeNumber,date:out.releaseDate};
    const prepared=prepareUpdate({seriesId:out.seriesId,release,id,video,cues,paragraphs,course:{vocabulary,quiz:courseQuiz},episodes:appendBase,readings,vocabularies,quizzes,series,seriesList,sourceUrls:{text:want.textOriginal,textTranslation:translationUrl,storybook:want.storybook},captionXml:xml,quizStatus});
    if(!prepared)throw Error('Unexpected duplicate after preflight');
    files=prepared.files;
    // The reader does not discover books from episodes.json. Keep its separate
    // PDF index in lockstep with every new reviewed episode publication.
    if(Number(out.level)>0){
      const pdfIndexRaw=await store.get('data/littlefox-episode-pdfs.json');
      if(pdfIndexRaw===null)throw Error('Missing global Storybook PDF index');
      const pdfIndex=JSON.parse(pdfIndexRaw);
      const existingPdf=checkPdfIndex(pdfIndex);
      const pdfCheck=await verifyOfficialPdfHeader();
      step('official_storybook_pdf_header_verified',pdfCheck);
      if(existingPdf&&existingPdf.availability!=='pdf')
        throw Error('Existing Storybook catalog entry is not verified as PDF');
      if(!existingPdf){
        const row=episodePdfRow({title:out.title,titleZh:''},series);
        files['data/littlefox-episode-pdfs.json']=JSON.stringify([...pdfIndex,row])+'\n';
        step('storybook_catalog_entry_prepared',{contentId:id,episodeNumber:out.episodeNumber,previousRows:pdfIndex.length});
      }
    }
    }
    step('r2_patch_prepared',{files:Object.keys(files).length});
    if(!req.publish){
      report.status='dry_run_passed';
    }else{
      if(process.env.LF_ALLOW_PUBLISH!=='1')throw Error('Publishing environment safeguard not enabled');
      const backupId=new Date().toISOString().replace(/[:.]/g,'-');
      for(const key of Object.keys(files).filter(k=>k.endsWith('.json'))){
        const prior=await store.get(key);
        if(prior!==null)await store.put('data/__littlefox-sync/backups/'+backupId+'/'+key.slice(5),prior);
      }
      step('backups_written');
      const order=Object.keys(files).filter(k=>k!=='data/series-list.json'&&!k.endsWith('/episodes.json')).concat(
        Object.keys(files).filter(k=>k.endsWith('/episodes.json')),['data/series-list.json']);
      for(const key of order){
        const content=files[key];
        await store.put(key,content,key.endsWith('.vtt')?'text/vtt; charset=utf-8':key.endsWith('.xml')?'application/xml; charset=utf-8':'application/json; charset=utf-8');
        const received=await store.get(key);
        if(received!==content)throw Error('R2 readback mismatch '+key);
      }
      report.status=video?'published_verified':'published_without_video_verified';step('r2_written_and_readback',{objects:order.length,videoStatus:video?'available':'awaiting_user_video',quizStatus:song?'not_applicable':quizStatus||'legacy'});
    }
  }
}catch(e){report.status='blocked';report.error=String(e.message||e).slice(0,500)}
await fs.writeFile('/tmp/littlefox-v2-publish-report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
if(report.status==='blocked')process.exitCode=1;


