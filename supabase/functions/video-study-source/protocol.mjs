import {createHash} from 'node:crypto';
export const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
export const isPone=s=>typeof s==='string'&&/^https:\/\/u\.pone\.rs\/[A-Za-z0-9_-]+\.(?:json|txt)$/.test(s);
export const isTask=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const isCourse=s=>typeof s==='string'&&/^vs-[a-z0-9_-]{1,97}$/.test(s);
export const categories=['英语学习','影视片段','动画','知识科普','日常英语'];
export const levels=['A1','A2','B1','B2','C1','C2'];
function str(s,max,required=false){if(typeof s!=='string'||s.length>max||(required&&!s.trim()))throw Error('Invalid text metadata');return s.trim()}
export function video(s){
 if(s?.type==='movie'){
  if(typeof s.movie_resource_id!=='string'||!(/^[A-Za-z0-9_.-]{1,160}$/).test(s.movie_resource_id)||['.','..'].includes(s.movie_resource_id)||s.url!==undefined)throw Error('Invalid shared movie resource');
  return {type:'movie',movie_resource_id:s.movie_resource_id};
 }
 if(!s||!['bilibili','hls'].includes(s.type)||typeof s.url!=='string'||s.url.length>2000)throw Error('Invalid video source');
 const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('Video must be a public HTTPS URL');
 if(s.type==='bilibili'){
  const m=u.pathname.match(/^\/video\/(BV[A-Za-z0-9]{10})\/?$/),p=Number(u.searchParams.get('p')||1);
  if(u.hostname!=='www.bilibili.com'||u.port||!m||!Number.isSafeInteger(p)||p<1||p>1000)throw Error('Invalid BV or page');
  return {type:'bilibili',url:'https://www.bilibili.com/video/'+m[1]+'/?p='+p,bvid:m[1],p};
 }
 if(!/\.m3u8$/i.test(u.pathname)||[...u.searchParams.keys()].some(k=>/token|auth|secret|signature|credential|session|password|policy|key|expires/i.test(k)))throw Error('Use a public M3U8 without access credentials or expiring tokens');
 return {type:'hls',url:u.href};
}
export function normalizeTrack(rows,allowEmpty=false){
 if(!Array.isArray(rows)||rows.length>20000||(!allowEmpty&&!rows.length))throw Error('Subtitle track missing or too large');
 const out=[],seen=new Set();for(const x of rows){const start_ms=x.start_ms,end_ms=x.end_ms,text=str(x.text,2000,true);if(!Number.isSafeInteger(start_ms)||!Number.isSafeInteger(end_ms)||start_ms<0||end_ms<=start_ms||end_ms>86400000)throw Error('Invalid subtitle timing');const c={start_ms,end_ms,text},k=JSON.stringify(c);if(!seen.has(k)){seen.add(k);out.push(c)}}
 return out.sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms);
}
export function normalizeMeta(x){
 if(!isCourse(x.course_id)||!categories.includes(x.category)||!levels.includes(x.cefr_hint))throw Error('Invalid course ID, category or level hint');
 const cover_url=str(x.cover_url||'',2000);if(cover_url&&!/^https:\/\/[^/]+\/[^?#]+(?:\?[^#]*)?$/.test(cover_url)&&!/^\/data\/[A-Za-z0-9_./-]+$/.test(cover_url))throw Error('Invalid cover URL');
 if(cover_url&&/^https:/i.test(cover_url)){const c=new URL(cover_url);if(c.username||c.password||[...c.searchParams.keys()].some(k=>/token|auth|secret|signature|credential|session|password|policy|key|expires/i.test(k)))throw Error('Use a public cover URL')}
 const duration_seconds=x.duration_seconds;if(!Number.isInteger(duration_seconds)||duration_seconds<0||duration_seconds>86400)throw Error('Invalid duration');
 return {course_id:x.course_id,title_zh:str(x.title_zh,180,true),title_en:str(x.title_en||'',180),category:x.category,cefr_hint:x.cefr_hint,cover_url,duration_seconds,video:video(x.video)};
}
export function sourceTask(input){
 if(input?.authorized!==true)throw Error('Public use authorization required');
 const meta=normalizeMeta(input),en=normalizeTrack(input.en),zh=normalizeTrack(input.zh||[],true);
 const tracks={en:{language:'en',cues:en},zh:zh.length?{language:'zh',cues:zh}:null};
 const hashes={en:sha(JSON.stringify(tracks.en)),zh:tracks.zh?sha(JSON.stringify(tracks.zh)):null};
 const task_id=sha(JSON.stringify({meta,hashes}));
 return {task_id,meta,tracks,hashes};
}
export function makeManifest(task,urls){
 if(!isPone(urls.en)||(task.tracks.zh&&!isPone(urls.zh)))throw Error('Invalid Pone track URL');
 return {schemaVersion:1,kind:'video_study_source',task_id:task.task_id,authorized:true,meta:task.meta,tracks:{en:{url:urls.en,sha256:task.hashes.en,count:task.tracks.en.cues.length},zh:task.tracks.zh?{url:urls.zh,sha256:task.hashes.zh,count:task.tracks.zh.cues.length}:null}};
}
export function validateManifest(m){
 if(m?.schemaVersion!==1||m.kind!=='video_study_source'||m.authorized!==true||!isTask(m.task_id))throw Error('Invalid source manifest');
 const meta=normalizeMeta(m.meta);if(JSON.stringify(meta)!==JSON.stringify(m.meta))throw Error('Noncanonical metadata');
 for(const lang of ['en','zh']){const t=m.tracks?.[lang];if(lang==='zh'&&t===null)continue;if(!t||!isPone(t.url)||!isTask(t.sha256)||!Number.isInteger(t.count)||t.count<1||t.count>20000)throw Error('Invalid subtitle reference')}
 const hashes={en:m.tracks.en.sha256,zh:m.tracks.zh?.sha256||null};if(sha(JSON.stringify({meta,hashes}))!==m.task_id)throw Error('Source task digest mismatch');
 return m;
}
export function validateTrack(raw,ref,lang){
 if(sha(raw)!==ref.sha256)throw Error('Subtitle digest mismatch');
 const t=JSON.parse(raw);if(t.language!==lang)throw Error('Subtitle language mismatch');
 const cues=normalizeTrack(t.cues);if(cues.length!==ref.count||JSON.stringify({language:lang,cues})!==raw)throw Error('Subtitle content mismatch');
 return cues;
}
export async function boundedText(response,limit=4*1024*1024){
 if(!response.ok)throw Error('Read failed HTTP '+response.status);
 if(Number(response.headers.get('content-length'))>limit)throw Error('Resource too large');
 const reader=response.body.getReader(),decoder=new TextDecoder();let n=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit)throw Error('Resource too large');text+=decoder.decode(value,{stream:true})}return text+decoder.decode()}finally{await reader.cancel().catch(()=>{})}
}
