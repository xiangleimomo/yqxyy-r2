/** Reviewed official Quiz and user-authorized, independently supplied HLS. */
export const COURSE_POLICY='official_quiz_deferred_video_v1';
export const VIDEO_MODE='littlefox_video_supplement_v1';
export const isDeferredCourse=o=>o.coursePolicy===COURSE_POLICY||(typeof o.releaseDate==='string'&&o.releaseDate>='2026-12-14');
const clean=s=>String(s??'').trim();
export function reviewedOfficialQuiz(o,paragraphs){
 if(o.coursePolicy!==COURSE_POLICY||o.publicationAuthorized!==true)throw Error('New course requires reviewed policy and publication authorization');
 if(!o.quiz){
  const status=Number(o.level)>=3?'awaiting_official_quiz':'not_applicable';
  if(o.quizStatus!==status)throw Error('Missing Quiz needs explicit status '+status);
  return {quiz:null,quizStatus:status};
 }
 const q=o.quiz;
 if(o.quizStatus!=='available'||q.source!=='official-quiz'||q.sourceContentId!==o.contentId||o.sourceVerification?.officialQuiz!==true)
  throw Error('Official Quiz requires reviewed same-C-ID official source');
 if(!Array.isArray(q.questions)||q.questions.length<1||q.questions.length>30)throw Error('Invalid official Quiz question count');
 const questions=q.questions.map((x,i)=>{
  const at='Official Quiz Q'+(i+1);
  if(!clean(x.question)||!Array.isArray(x.options)||x.options.length<2||x.options.length>8||
    x.options.some((a,j)=>a?.key!=='ABCDEFGH'[j]||!clean(a.text))||
    new Set(x.options.map(a=>clean(a.text).toLowerCase().replace(/\s+/g,' '))).size!==x.options.length)
   throw Error(at+' invalid options or question');
  if(!x.options.some(a=>a.key===x.answer))throw Error(at+' invalid answer');
  if(!/[\u3400-\u9fff]/u.test(clean(x.explanation))||/^(请根据本集阅读内容作答|根据本集故事内容选择正确答案|根据故事内容作答)/.test(clean(x.explanation)))
   throw Error(at+' needs specific Chinese explanation');
  const e=x.evidence;
  if(e?.sourceContentId!==o.contentId)throw Error(at+' evidence C-ID mismatch');
  let evidence;
  if(Array.isArray(e.paragraphIds)&&e.paragraphIds.length){
   if(!e.paragraphIds.every(pid=>paragraphs.some(p=>p.id===pid)))throw Error(at+' invalid paragraph');
   const p=paragraphs.find(p=>p.id===e.paragraphIds[0]);
   if(e.quote&&e.quote!==p.text)throw Error(at+' quote mismatch');
   evidence={...e,quote:p.text};
  }else{
   if(e.source!=='official-quiz'||e.quote)throw Error(at+' needs official answer evidence or real paragraph');
   evidence={sourceContentId:o.contentId,source:'official-quiz'};
  }
  return {question:x.question,options:x.options.map(a=>({key:a.key,text:a.text})),answer:x.answer,explanation:x.explanation,evidence};
 });
 return {quiz:{source:'official-quiz',sourceContentId:o.contentId,questions},quizStatus:'available'};
}
export function applyVideoSupplement(episodes,s,o){
 if(s?.schemaVersion!==1||s.mode!==VIDEO_MODE||s.reviewStatus!=='approved'||s.publicationAuthorized!==true||s.publicDistribution!==true)
  throw Error('Video supplement requires explicit authorization for public platform playback');
 if(s.contentId!==o.contentId||s.seriesId!==o.seriesId||s.episodeNumber!==o.episodeNumber)
  throw Error('Video supplement identity mismatch');
 if(typeof s.hlsUrl!=='string'||s.hlsUrl!==s.hlsUrl.trim()||s.hlsUrl.length>2048)
  throw Error('Invalid HLS URL');
 let u;
 try{u=new URL(s.hlsUrl)}catch{throw Error('Invalid HLS URL')}
 // Never dereference an arbitrary URL or expose private credentials.
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.port||
    !u.hostname.includes('.')||/^\d+(?:\.\d+){3}$/.test(u.hostname)||/\.(local|internal|localhost)$/i.test(u.hostname)||
    !u.pathname.toLowerCase().endsWith('.m3u8'))
  throw Error('Use publicly distributable HTTPS M3U8 without credentials or query tokens');
 if(s.replaceExisting!==undefined&&typeof s.replaceExisting!=='boolean')throw Error('Invalid replacement flag');
 const matches=episodes.map((e,i)=>({e,i})).filter(({e})=>Number(e.episodeId)===o.episodeNumber||e.sourceContentId===o.contentId||e.storyBook?.contentId===o.contentId);
 if(matches.length!==1)throw Error('Video supplement requires one existing episode');
 const {e,i}=matches[0];
 if(Number(e.episodeId)!==o.episodeNumber||(e.sourceContentId||e.storyBook?.contentId)!==o.contentId||
   (e.sourceContentId&&e.storyBook?.contentId&&e.sourceContentId!==e.storyBook.contentId))
  throw Error('Existing episode identity conflict');
 if(e.video?.hlsUrl&&e.video.hlsUrl!==s.hlsUrl&&s.replaceExisting!==true)throw Error('Existing video differs; explicit replaceExisting required');
 if(!e.video?.hlsUrl&&e.videoStatus!=='awaiting_user_video')throw Error('Episode is not awaiting user video');
 const updated={...e,sourceType:'hls',videoStatus:'available',video:{...(e.video||{}),source:'hls',hlsUrl:s.hlsUrl},
  modules:{...(e.modules||{}),watch:true},sourceUrls:{...(e.sourceUrls||{}),video:s.hlsUrl}};
 return {episodes:episodes.map((row,n)=>n===i?updated:row),changed:JSON.stringify(updated)!==JSON.stringify(e)};
}
export async function publishVideoSupplement({store,target,originalRaw,supplement,out,publish,allowPublish,now=new Date()}){
 if(typeof originalRaw!=='string')throw Error('Original episode index missing');
 const r=applyVideoSupplement(JSON.parse(originalRaw),supplement,out);
 if(!r.changed)return {status:'video_already_present_verified',changedObjects:0};
 if(!publish)return {status:'video_supplement_dry_run_passed',changedObjects:0};
 if(!allowPublish)throw Error('Publishing safeguard disabled');
 if(await store.get(target)!==originalRaw)throw Error('Episode index changed; retry');
 const backup='data/__littlefox-sync/backups/video-supplement-'+out.contentId+'-'+now.toISOString().replace(/[:.]/g,'-')+'/'+target.slice(5);
 await store.put(backup,originalRaw);
 if(await store.get(backup)!==originalRaw)throw Error('Video backup readback failed');
 const next=JSON.stringify(r.episodes,null,2)+'\n';
 await store.put(target,next);
 if(await store.get(target)!==next)throw Error('Video R2 readback mismatch');
 return {status:'video_supplemented_verified',changedObjects:1,backup};
}
