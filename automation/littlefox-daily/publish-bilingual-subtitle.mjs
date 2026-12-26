import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {bilingualTextParagraphs,ORIGINAL_TEXT,TRANSLATED_TEXT} from './core.mjs';
import {buildStore} from './publish-subtitle-timeline.mjs';
import {alignApprovedRedMagicPanels,redMagicPanelProfile} from './red-magic-subtitle-panels.mjs';
import {alignReviewedLemonadePanels,lemonadePanelProfile} from './lemonade-subtitle-panels.mjs';
import {alignReviewedCampTranslation,campEvergreenReviewProfile} from './camp-evergreen-subtitle-review.mjs';
import {isReviewedDefaultHls,alignReviewedTkOfficialRows} from './three-kingdoms-subtitle-routing.mjs';
import {alignPairedOfficialRows,pairedOfficialRowsProfile,alignMergedOfficialPanels,mergedOfficialPanelsProfile,alignSymmetricEmptyOfficialRows,symmetricEmptyRowsProfile} from './paired-official-subtitle-rows.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const hashOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const cidOK=x=>typeof x==='string'&&/^C\d{7}$/.test(x);
const timestamp=/^\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}$/;
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
function parseEnglish(text){
 const [head,...body]=text.trimEnd().split('\n\n');assert.equal(head,'WEBVTT');
 return body.map((b,i)=>{
  const [id,time,...lines]=b.split('\n');assert(String(i+1)===id&&timestamp.test(time)&&lines.length>0&&lines.every(l=>l.trim()),'Invalid EN subtitle block');
  assert(!/\[n3?@|\[[iges]@|@[iges]\]/i.test(lines.join(' ')),'English subtitle has source-format residue');
  return {id,time,text:lines.join(' ')};
 });
}
export function buildBilingualVtts(enText,rows,cuts){
 const en=parseEnglish(enText);
 assert(Array.isArray(rows)&&rows.length>0&&rows.length===cuts?.length,'Translation anchors do not match official Read');
 let i=0;
 const zhTexts=[];
 for(const [j,row] of rows.entries()){
  const cn=row.translation, breaks=cuts[j];
  assert(typeof cn==='string'&&/[\u3400-\u9fff]/u.test(cn)&&Array.isArray(breaks)&&breaks.length<=12,'Invalid translation split');
  let prev=0;const para=[];
  for(const stop of [...breaks,cn.length]){
   assert(Number.isInteger(stop)&&stop>prev&&stop<=cn.length,'Invalid translation boundary');
   const text=cn.slice(prev,stop).trim();
   assert(text.length<=150&&/[\u3400-\u9fff]/u.test(text)&&!/[<>\r\n]|\[n3?@|\[[iges]@|@[iges]\]/i.test(text),'Invalid Chinese dialogue');
   para.push(text);prev=stop;
  }
  const segment=en.slice(i,i+para.length);assert(segment.length===para.length,'Too many Chinese cues');
  assert.deepEqual(words(segment.map(x=>x.text).join(' ')),words(row.text),'English cue partition does not reproduce official paragraph');
  zhTexts.push(...para);i+=para.length;
 }
 assert.equal(i,en.length,'English cue coverage differs');
 const format=bi=>'WEBVTT\n\n'+en.map(({id,time,text},i)=>[id,time,...(bi?[text]:[]),zhTexts[i]].join('\n')).join('\n\n')+'\n';
 return {zh:format(false),bilingual:format(true),cueCount:i};
}
function reviewed(m){
 assert(m?.schemaVersion===1&&m.mode==='littlefox_bilingual_subtitle_v1'&&m.reviewStatus==='approved'&&m.publicationAuthorized===true&&cidOK(m.fc_id)&&
  /^[a-z0-9][a-z0-9-]{0,99}$/.test(m.seriesId??'')&&Number.isSafeInteger(m.episodeNumber)&&m.episodeNumber>0&&m.episodeNumber<=99999,'Bad reviewed bilingual request');
 for(const k of ['englishSha256','translationRowsSha256','chineseSha256','bilingualSha256'])assert(hashOK(m[k]),'Missing reviewed SHA-256');
 assert(Array.isArray(m.cuts)&&m.cuts.length<=1500,'Invalid reviewed cut map');
 assert(!Object.keys(m).some(k=>/url|token|password|secret/i.test(k)),'URLs or credentials are not accepted');
}
function reviewedBoundaryCorrection(m){
 const c=m.cueBoundaryCorrection;
 if(c===undefined)return null;
 assert(m.seriesId==='little-fox-red-magic-fs0059'&&m.translationProfile===redMagicPanelProfile&&m.episodeNumber>=129&&m.episodeNumber<=139&&
   m.fc_id==='C'+String(m.episodeNumber+7016+(m.episodeNumber>=131?1:0)).padStart(7,'0'),'Boundary correction scope mismatch');
 assert(c&&Object.keys(c).sort().join(',')==='previousBilingualSha256,previousChineseSha256'&&hashOK(c.previousChineseSha256)&&hashOK(c.previousBilingualSha256)&&c.previousChineseSha256!==m.chineseSha256&&c.previousBilingualSha256!==m.bilingualSha256,'Invalid reviewed boundary correction');
 return c;
}
export function matchesReviewedBoundaryCorrection(previous,next){
 try{
  reviewed(previous);reviewed(next);
  const c=reviewedBoundaryCorrection(next);
  if(!c||previous.cueBoundaryCorrection!==undefined||previous.retryOfRunId!==undefined||next.retryOfRunId!==undefined)return false;
  const {cuts:oldCuts,chineseSha256:oldZh,bilingualSha256:oldBi,...oldStable}=previous;
  const {cuts:newCuts,chineseSha256,bilingualSha256,cueBoundaryCorrection,...newStable}=next;
  return c.previousChineseSha256===oldZh&&c.previousBilingualSha256===oldBi&&
   JSON.stringify(oldStable)===JSON.stringify(newStable)&&JSON.stringify(oldCuts)!==JSON.stringify(newCuts);
 }catch{return false;}
}
async function getOfficialText(http,url){
 const r=await http(url,{redirect:'error',signal:AbortSignal.timeout(18000)});assert(r.ok,'Official Read or Trans unavailable');
 const s=await r.text();assert(s.length>0&&s.length<=2_500_000,'Invalid official Read length');return s;
}
export async function applyReviewedBilingual({m,store,http=fetch,publish=false,allowPublish=false}){
 reviewed(m);
 const correction=reviewedBoundaryCorrection(m);
 const indexKey='data/'+m.seriesId+'/episodes.json', fixed='data/'+m.seriesId+'/subtitles/', n=String(m.episodeNumber).padStart(3,'0');
 const enKey=fixed+n+'.vtt';
 const revision=m.bilingualSha256.slice(0,20), zhKey=fixed+'bilingual/'+n+'/'+revision+'/zh.vtt', biKey=fixed+'bilingual/'+n+'/'+revision+'/en-zh.vtt';
 const enUrl='/'+enKey, zhUrl='/'+zhKey, biUrl='/'+biKey;
 const [ind,en]=await Promise.all([store.get(indexKey),store.get(enKey)]);
 assert(ind&&en&&sha(en.text)===m.englishSha256,'Reviewed English timing is no longer current');
 const episodes=JSON.parse(ind.text);assert(Array.isArray(episodes));
 const hits=episodes.filter(e=>e.episodeId===m.episodeNumber||e.sourceContentId===m.fc_id||e.storyBook?.contentId===m.fc_id);
 assert(hits.length===1&&hits[0].episodeId===m.episodeNumber&&(hits[0].sourceContentId||hits[0].storyBook?.contentId)===m.fc_id&&
  (!hits[0].sourceContentId||!hits[0].storyBook?.contentId||hits[0].sourceContentId===hits[0].storyBook.contentId)&&
  isReviewedDefaultHls(m,hits[0],true),'Unexpected playback/caption route');
 const ep=hits[0], oldTracks=ep.subtitleTracks||{};
 if(correction){
  const oldRoot=fixed+'bilingual/'+n+'/'+correction.previousBilingualSha256.slice(0,20)+'/';
  const hasExpectedPointers=(oldTracks.english===enUrl&&oldTracks.chinese==='/'+oldRoot+'zh.vtt'&&oldTracks.englishChinese==='/'+oldRoot+'en-zh.vtt');
  const alreadyCorrected=(oldTracks.english===enUrl&&oldTracks.chinese===zhUrl&&oldTracks.englishChinese===biUrl);
  assert(hasExpectedPointers||alreadyCorrected,'Existing track mapping differs from reviewed correction baseline');
  const [oldZh,oldBi]=await Promise.all([store.get(oldRoot+'zh.vtt'),store.get(oldRoot+'en-zh.vtt')]);
  assert(oldZh&&oldBi&&sha(oldZh.text)===correction.previousChineseSha256&&sha(oldBi.text)===correction.previousBilingualSha256,'Existing tracks differ from reviewed correction baseline');
 }else assert((!oldTracks.english||oldTracks.english===enUrl)&&(!oldTracks.englishChinese||oldTracks.englishChinese===biUrl)&&(!oldTracks.chinese||oldTracks.chinese===zhUrl),'Existing track mapping differs');
 const [org,trans]=await Promise.all([getOfficialText(http,ORIGINAL_TEXT(m.fc_id)),getOfficialText(http,TRANSLATED_TEXT(m.fc_id))]);
 const rows=m.translationProfile===undefined?bilingualTextParagraphs(org,trans):m.translationProfile===redMagicPanelProfile?alignApprovedRedMagicPanels(m,org,trans):m.translationProfile===lemonadePanelProfile?alignReviewedLemonadePanels(m,org,trans):m.translationProfile===campEvergreenReviewProfile?alignReviewedCampTranslation(m,org,trans):m.translationProfile===pairedOfficialRowsProfile?alignPairedOfficialRows(org,trans,en.text):m.translationProfile===mergedOfficialPanelsProfile?alignMergedOfficialPanels(org,trans,en.text):m.translationProfile===symmetricEmptyRowsProfile?alignSymmetricEmptyOfficialRows(m,org,trans,en.text):alignReviewedTkOfficialRows(m,org,trans);
 assert.equal(sha(JSON.stringify(rows)),m.translationRowsSha256,'Official bilingual text changed');
 const out=buildBilingualVtts(en.text,rows,m.cuts);
 assert.equal(sha(out.zh),m.chineseSha256,'Reviewed Chinese VTT changed');
 assert.equal(sha(out.bilingual),m.bilingualSha256,'Reviewed bilingual VTT changed');
 const details={episodeId:m.episodeNumber,seriesId:m.seriesId,contentId:m.fc_id,englishKey:enKey,chineseKey:zhKey,bilingualKey:biKey,cueCount:out.cueCount,englishSha256:m.englishSha256,chineseSha256:m.chineseSha256,bilingualSha256:m.bilingualSha256};
 const lookup=async(k,value)=>{const obj=await store.get(k);if(obj)assert.equal(obj.text,value,'A versioned subtitle key has different bytes');return obj};
 const entries=[[zhKey,out.zh],[biKey,out.bilingual]];
 if(oldTracks.englishChinese===biUrl&&oldTracks.chinese===zhUrl){
  for(const [key,value] of entries)assert(await lookup(key,value),'Referenced track missing');
  return {...details,status:'bilingual_subtitles_already_verified'};
 }
 if(!publish)return {...details,status:'bilingual_subtitle_dry_run_passed'};
 assert(allowPublish,'Publishing safeguard disabled');
 for(const [key,value] of entries){
  if(!await lookup(key,value))await store.put(key,value,{'If-None-Match':'*'});
  assert(await lookup(key,value),'New bilingual subtitle object did not read back');
 }
 const [head,current,english]=await Promise.all([store.head(indexKey),store.get(indexKey),store.get(enKey)]);
 assert(current?.text===ind.text&&english?.text===en.text,'Episode index or English subtitles changed during publication');
 const etag=current.etag;
 let condition;
 if(etag&&/^"[^"]+"$/.test(etag)&&head?.etag===etag)condition={'If-Match':etag};
 else if(current.lastModified&&head?.lastModified===current.lastModified&&Number.isFinite(Date.parse(current.lastModified))&&Date.parse(current.lastModified)<Date.now()-2000)condition={'If-Unmodified-Since':current.lastModified};
 assert(condition,'No safe conditional index write available');
 const backup='data/__littlefox-sync/bilingual-subtitle-backups/'+m.seriesId+'/'+m.fc_id+'/'+sha(ind.text)+'.json';
 if(!await lookup(backup,ind.text))await store.put(backup,ind.text,{'If-None-Match':'*'},'application/json; charset=utf-8');
 assert(await lookup(backup,ind.text),'Cannot verify episode index backup');
 ep.subtitleTracks={...oldTracks,english:enUrl,englishChinese:biUrl,chinese:zhUrl};
 const next=JSON.stringify(episodes,null,2)+'\n';
 assert((await store.get(indexKey))?.text===ind.text&&(await store.get(enKey))?.text===en.text,'Episode index or EN changed before conditional write');
 await store.put(indexKey,next,condition,'application/json; charset=utf-8');
 assert((await store.get(indexKey))?.text===next,'Episode index failed readback');
 assert((await store.get(enKey))?.text===en.text,'English subtitle changed during index readback');
 return {...details,status:'bilingual_subtitles_published_verified',backup,indexSha256:sha(next)};
}
export async function publishReviewedBilingual({id,publish,env=process.env}){
 const report={contentId:id,status:'checking',requestedPublish:publish};
 try{
  assert(cidOK(id),'Invalid bilingual C-ID');const m=JSON.parse(await readFile('automation/littlefox-daily/bilingual-supplements/'+id+'.json','utf8'));assert.equal(m.fc_id,id);
  Object.assign(report,await applyReviewedBilingual({m,store:await buildStore(env),publish,allowPublish:env.LF_ALLOW_PUBLISH==='1'}));
 }catch(e){report.status='failed';report.error=String(e?.message||'Error').replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,400);}
 await writeFile('/tmp/littlefox-v2-publish-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('LF_BILINGUAL_SUBTITLE '+JSON.stringify(report));
 if(report.status==='failed')throw Error(report.error);
}

export function validateReviewedBilingualBatch(manifests){
 assert(Array.isArray(manifests)&&manifests.length>=2&&manifests.length<=8,'A bilingual batch requires 2–8 reviewed requests');
 for(const m of manifests){
  reviewed(m);
  assert(m.cueBoundaryCorrection===undefined&&m.retryOfRunId===undefined,'A correction or single-episode retry must be published on its own');
 }
 assert(manifests.every(m=>m.seriesId===manifests[0].seriesId),'Only one series per bilingual batch');
 assert(new Set(manifests.map(m=>m.fc_id)).size===manifests.length&&new Set(manifests.map(m=>m.episodeNumber)).size===manifests.length,'Duplicate C-ID or episode in bilingual batch');
 return [...manifests].sort((a,b)=>a.episodeNumber-b.episodeNumber);
}
export async function applyReviewedBilingualBatch({manifests,store,http=fetch,allowPublish=false}){
 assert(allowPublish,'Publishing safeguard disabled');
 const sorted=validateReviewedBilingualBatch(manifests);
 for(const m of sorted)await applyReviewedBilingual({m,store,http});
 const items=[];
 for(const m of sorted){
  try{items.push(await applyReviewedBilingual({m,store,http,publish:true,allowPublish}));}
  catch(e){items.push({contentId:m.fc_id,episodeId:m.episodeNumber,status:'failed',error:String(e?.message||'Error').replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,400)});break;}
 }
 return items;
}
export async function publishReviewedBilingualBatch({ids,env=process.env}){
 const report={mode:'littlefox_bilingual_batch_v1',requestedPublish:true,status:'checking',items:[]};
 try{
  assert(Array.isArray(ids)&&ids.every(cidOK),'Invalid content ID list');
  const manifests=await Promise.all(ids.map(async id=>{const m=JSON.parse(await readFile('automation/littlefox-daily/bilingual-supplements/'+id+'.json','utf8'));assert.equal(m.fc_id,id);return m;}));
  report.items=await applyReviewedBilingualBatch({manifests,store:await buildStore(env),allowPublish:env.LF_ALLOW_PUBLISH==='1'});
  report.status=report.items.length===ids.length&&report.items.every(x=>['bilingual_subtitles_published_verified','bilingual_subtitles_already_verified'].includes(x.status))?'bilingual_batch_published_verified':'bilingual_batch_incomplete';
 }catch(e){report.status='failed';report.error=String(e?.message||'Error').replace(/https?:\/\/\S+/gi,'[redacted URL]').slice(0,400);}
 await writeFile('/tmp/littlefox-v2-publish-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('LF_BILINGUAL_SUBTITLE_BATCH '+JSON.stringify(report));
 if(report.status!=='bilingual_batch_published_verified')throw Error(report.error||'Bilingual batch not fully published');
}

