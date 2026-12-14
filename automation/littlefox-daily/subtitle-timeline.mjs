/**
 * Little Fox subtitle timeline, for authorized video packages only.
 *
 * Deterministic offline helper; it never opens a player or requests a URL.
 * Pass the same episode's official contents_info row captured in the normal,
 * authorized playback flow. Pass trimmed media only with a reviewed edit
 * record binding both asset fingerprints and the exact number of seconds cut.
 * Return value records fingerprints, not official video URLs or tokens.
 * Always calculate from original XML, never from a previously aligned VTT.
 * These candidates are not approved for upload until an actual three-point
 * playback check passes. Keep original XML bytes apart from generated VTT.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const NS_PER_MS=1_000_000n, NS_PER_SECOND=1_000_000_000n;
const OFFICIAL=new Set(['cdn.littlefox.com','cdn.littlefox.co.kr']);
const ID=/^C\d{7}$/;
const sha=x=>createHash('sha256').update(x).digest('hex');
function secondsToNs(value,name){
 assert(typeof value==='string'||typeof value==='number',name+' is missing');
 const repr=String(value);
 assert(/^\d{1,5}(?:\.\d{1,9})?$/.test(repr),name+' must be a nonnegative decimal in seconds (up to 9 fractional digits)');
 const [whole,frac='']=repr.split('.');
 return BigInt(whole)*NS_PER_SECOND+BigInt(frac.padEnd(9,'0'));
}
const rounded=ns=>Number((ns+NS_PER_MS/2n)/NS_PER_MS);
function videoUrl(input,base){
 assert(typeof input==='string'&&input.trim().length>0,'Video URL is missing');
 const u=new URL(input.trim(),base);
 assert(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.port,
  'Expected a secure media URL');
 return u;
}
export function readPlaybackContext(contentsInfo, expectedFcId, platformVideoUrl, {officialBase='https://cdn.littlefox.com/',editRecord=null}={}){
 assert(ID.test(expectedFcId)&&Array.isArray(contentsInfo),'Invalid episode or contents_info');
 const found=contentsInfo.filter(x=>x?.fc_id===expectedFcId);
 assert(found.length===1,'Official C-ID does not uniquely match');
 const row=found[0], base=videoUrl(officialBase);
 assert(OFFICIAL.has(base.hostname),'Unexpected official CDN host');
 const official=videoUrl(row.video_url,base), active=videoUrl(platformVideoUrl);
 assert(OFFICIAL.has(official.hostname),'Unofficial video metadata host');
 const values={fc_id:row.fc_id,title_time:String(row.title_time),play_time:String(row.play_time),play_subtime:String(row.play_subtime)};
 for(const [k,v] of Object.entries(values))if(k!=='fc_id')secondsToNs(v,k);
 const expectedOrigin=sha(official.href), expectedActive=sha(active.href);
 let cut='0';
 if(editRecord!==null){
  assert(editRecord?.fc_id===expectedFcId&&editRecord.sourceAssetSha256===expectedOrigin&&
   editRecord.targetAssetSha256===expectedActive&&editRecord.reviewStatus==='verified'&&
   editRecord.kind==='exact_authorized_trim','Trim record must match both assets and C-ID');
  assert(expectedOrigin!==expectedActive,'A seek/Skip cannot be recorded as a media cut');
  cut=String(editRecord.cut_start);
  assert(secondsToNs(cut,'cut_start')>0n,'Cut must be positive');
 }else{
  assert(official.href===active.href,'Video identity differs; confirm the exact playback version or verified cut before offsetting');
 }
 return Object.freeze({...values,cut_start:cut,officialAssetSha256:expectedOrigin,activeAssetSha256:expectedActive});
}
function shiftRawRows(rows,context){
 const delta=secondsToNs(context.title_time,'title_time')-secondsToNs(context.cut_start,'cut_start');
 let prev=-1;
 return rows.map(r=>{
  assert(Number.isSafeInteger(r.startMs)&&Number.isSafeInteger(r.endMs)&&r.startMs>=prev&&r.startMs>=0&&r.endMs>r.startMs&&typeof r.text==='string','Raw caption time must be an ordered, positive-span XML millisecond range');
  prev=r.startMs;
  const start=BigInt(r.startMs)*NS_PER_MS+delta,end=BigInt(r.endMs)*NS_PER_MS+delta;
  assert(start>=0n,'Cut overlaps dialogue; review explicitly instead of silently clipping');
  const startMs=rounded(start),endMs=rounded(end);assert(startMs<endMs,'Rounded subtitle has no duration');
  return {...r,startMs,endMs};
 });
}
/** parseOfficialXML is a verified parser returning original XML times as integer milliseconds. */
export function deriveTimedTrack({rawXml,parseOfficialXML,context,existing=null}){
 assert(typeof rawXml==='string'&&rawXml.length>0&&typeof parseOfficialXML==='function'&&ID.test(context?.fc_id),'Missing original XML, parser, or episode metadata');
 const rows=parseOfficialXML(rawXml);
 assert(Array.isArray(rows)&&rows.length>0,'Missing dialogue captions');
 const output=shiftRawRows(rows,context);
 const xmlSha256=sha(rawXml), outputSha256=sha(JSON.stringify(output));
 let state='candidate_from_original';
 if(existing){
  assert(existing.fc_id===context.fc_id&&existing.xmlSha256===xmlSha256&&Array.isArray(existing.cues),'Existing track lacks exact original-XML provenance');
  const existingHash=sha(JSON.stringify(existing.cues));
  assert(existingHash===existing.outputSha256,'Existing caption bytes differ from their record');
  if(existingHash===outputSha256&&existing.activeAssetSha256===context.activeAssetSha256)state='already_aligned';
 }
 return {state,cues:output,record:{...context,xmlSha256,outputSha256,offsetSeconds:Number(secondsToNs(context.title_time,'title_time')-secondsToNs(context.cut_start,'cut_start'))/1e9,cueCount:output.length,playbackVerification:'pending_start_middle_end'}};
}

// Local CLI: node subtitle-timeline.mjs request.json
// request.json: {fc_id, contentsInfo:[...], platformVideoUrl, rawXmlFile,
//                outputDirectory, officialBase?, editRecord?, existing?}
// Keep request.json private; it may contain signed playback metadata.
// The CLI never writes a live key. It produces a subtitle candidate and
// a redacted receipt in a new local directory for three-point playback QA.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
function cueTime(ms) {
 const h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
 return [h,m,s].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0');
}
export function normalizeLittleFoxVttText(text) {
 // Little Fox's player interprets these as layout and styling, not dialogue.
 return String(text)
  .replace(/\s*\[n3?@\s*/gi,' ')
  .replace(/\[(?:i|g|s|e)@|@(?:i|g|s|e)\]/gi,'')
  .trim();
}
export function serializeTimedVtt(rows, {legacyMarkers=false}={}) {
 return 'WEBVTT\n\n'+rows.map((r,i)=>
  String(i+1)+'\n'+cueTime(r.startMs)+' --> '+cueTime(r.endMs)+'\n'+(legacyMarkers?r.text:normalizeLittleFoxVttText(r.text))).join('\n\n')+'\n';
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 assert(process.argv.length===3,'Usage: node subtitle-timeline.mjs request.json');
 const r=JSON.parse(await readFile(process.argv[2],'utf8'));
 const ctx=readPlaybackContext(r.contentsInfo,r.fc_id,r.platformVideoUrl,{officialBase:r.officialBase,editRecord:r.editRecord??null});
 const rawXml=await readFile(r.rawXmlFile,'utf8');
 assert(/<Subtitle(?:\s[^>]*)?>[\s\S]*?<Paragraph\b[\s\S]*?<StartMilliseconds>\s*\d+\s*<\/StartMilliseconds>[\s\S]*?<EndMilliseconds>\s*\d+\s*<\/EndMilliseconds>/i.test(rawXml),'Expected official XML with explicit millisecond tags');
 const {parseCaptions}=await import('./core.mjs');
 const parseOfficialXML=xml=>parseCaptions(xml).map(c=>({startMs:Math.round(c.start*1000),endMs:Math.round(c.end*1000),text:c.text}));
 const t=deriveTimedTrack({rawXml,parseOfficialXML,context:ctx,existing:r.existing??null});
 assert(typeof r.outputDirectory==='string'&&r.outputDirectory.trim().length>0,'A new candidate directory is required');
 await mkdir(r.outputDirectory,{recursive:false});
 await writeFile(join(r.outputDirectory,'candidate.vtt'),serializeTimedVtt(t.cues),{flag:'wx'});
 await writeFile(join(r.outputDirectory,'caption-timing.json'),JSON.stringify({...t.record,state:t.state},null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({fc_id:r.fc_id,state:t.state,cues:t.cues.length,offsetSeconds:t.record.offsetSeconds,playbackVerification:t.record.playbackVerification}));
}
