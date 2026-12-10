(function(root){
"use strict";
const project="https://aswyecjfjayvrlijmwzl.supabase.co",key="sb_publishable_cvYDFPLXXh8GsjghlxT34w_g8js-pZ6",endpoint=project+"/functions/v1/video-study-storage";
const isPone=p=>typeof p==="string"&&/^https:\/\/u\.pone\.rs\/[A-Za-z0-9_-]+\.(?:json|txt)$/.test(p);
const isR2=p=>typeof p==="string"&&/^\/data\/video-study\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.json$/.test(p);
const validPath=p=>isR2(p)||isPone(p);
async function session(){
 try{const client=root.SFCloud?.client||root.parent?.SFCloud?.client;return (await client?.auth?.getSession())?.data?.session?.access_token||""}catch{return ""}
}
async function readJson(path){
 if(!validPath(path))throw Error("课程资源地址不合法");
 let r;
 if(isR2(path))r=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(20000)});
 else{
  // The resource address is retained as a Pone URL. A restricted read adapter
  // handles CORS, and checks catalog visibility or administrator privileges.
  const token=await session(),headers={apikey:key};
  if(token)headers.Authorization="Bearer "+token;
  r=await fetch(endpoint+"?path="+encodeURIComponent(path),{headers,cache:"no-store",signal:AbortSignal.timeout(20000)});
 }
 if(!r.ok)throw Error("课程资源读取失败 HTTP "+r.status);
 return r.json();
}
// Published revisions are immutable. Reuse only these public packs, never Pone or draft content.
const isRevisionPath=p=>typeof p==="string"&&/^\/data\/video-study\/published\/vs-[a-z0-9_-]+\/[a-f0-9]{20}\/course\.json$/.test(p);
const packCache=new Map(),packFlights=new Map(),packTTL=300000;
function copyPack(p){return JSON.parse(JSON.stringify(p))}
async function readPackNetwork(path){
 const speculative=new Map();
 if(isRevisionPath(path))for(const lang of ["en","zh"]){const ref=path.replace(/course\.json$/,lang+".json");speculative.set(ref,readJson(ref).then(value=>({status:"fulfilled",value}),reason=>({status:"rejected",reason})))}
 const pack=root.VSCore.validate(await readJson(path)),refs=pack.media?.subtitle_tracks;
 if(!refs)return pack;
 // Do not silently fall back to the legacy, many-to-many Chinese projection.
 const [en,zh]=await Promise.allSettled(["en","zh"].map(lang=>refs[lang]?(speculative.has(refs[lang])?speculative.get(refs[lang]).then(result=>{if(result.status==="rejected")throw result.reason;return result.value}):readJson(refs[lang])).then(data=>root.VSCore.subtitleTrack(data,lang)):Promise.resolve(null)));
 const sourceTracks={en:null,zh:null,error:""};
 if(en.status==="fulfilled"&&en.value&&root.VSCore.samePrimaryTrack(pack.subtitles,en.value))sourceTracks.en=en.value;
 else if(refs.en)sourceTracks.error="原始英文轨道读取或校验失败；使用课程英文时间轴";
 if(zh.status==="fulfilled"&&zh.value)sourceTracks.zh=zh.value;
 else if(refs.zh){sourceTracks.zh=[];sourceTracks.error=[sourceTracks.error,"原始中文轨道读取失败，请重试课程"].filter(Boolean).join("；")}
 pack.sourceTracks=sourceTracks;return pack;
}
async function readPack(path){
 if(!isRevisionPath(path))return readPackNetwork(path);
 // The parent catalogue and the lesson iframe share one in-memory public cache.
 try{if(root.parent&&root.parent!==root&&root.parent.location.origin===root.location.origin&&root.parent.VSStorage?.isRevisionPath?.(path))return await root.parent.VSStorage.readPack(path)}catch{}
 const entry=packCache.get(path);if(entry&&Date.now()-entry.at<packTTL){packCache.delete(path);packCache.set(path,entry);return copyPack(entry.pack)}
 if(entry)packCache.delete(path);
 let pending=packFlights.get(path);
 if(!pending){pending=readPackNetwork(path).then(pack=>{if(pack.status==="published"&&!pack.sourceTracks?.error){packCache.set(path,{at:Date.now(),pack:copyPack(pack)});while(packCache.size>6)packCache.delete(packCache.keys().next().value)}return pack});packFlights.set(path,pending)}
 try{return copyPack(await pending)}finally{if(packFlights.get(path)===pending)packFlights.delete(path)}
}
async function submitSource(payload,token){
 if(!token)throw Error("请先登录管理员账号");
 const r=await fetch(project+"/functions/v1/content-admin-inbox",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:'submit_source',payload}),signal:AbortSignal.timeout(145000)});
 let d;try{d=await r.json()}catch{throw Error("素材服务异常 HTTP "+r.status)}
 if(!r.ok)throw Error(d.error||"素材上传失败");
 if(!isPone(d.task?.source_url)||!/^[a-f0-9]{64}$/.test(d.task?.task_id||""))throw Error("任务登记结果不合法");
 return d.task;
}
async function readCatalog(){
 const r=await fetch("/data/video-study/catalog-v2.json",{cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(r.status===404)return [];
 if(!r.ok)throw Error("R2课程目录读取失败 HTTP "+r.status);
 const data=await r.json();if(data.schemaVersion!==1||!Array.isArray(data.courses))throw Error("R2课程目录格式错误");
 return data.courses.filter(x=>/^vs-[a-z0-9_-]{1,97}$/.test(x.id)&&isR2(x.course_path)&&["published","offline"].includes(x.status)).map(x=>({...x,registry:"r2"}));
}
// Whole-film playback reads its independently registered original bilingual
// track bundle, never a concatenation of lesson excerpts or a title match.
async function readMovieTracks(id){
 if(!root.VSCore.movieResourceId(id)||!/^[A-Za-z0-9_-]{1,160}$/.test(id))throw Error("电影资源ID不合法");
 const path="/data/video-study/movie-tracks/"+id+"/bundle.json";
 const value=await readJson(path);
 if(value?.schemaVersion!==1||value.movie_resource_id!==id||value.source_kind!=="original_full_film"||!Number.isSafeInteger(value.start_ms)||!Number.isSafeInteger(value.end_ms)||value.end_ms<=value.start_ms||!/^[a-f0-9]{64}$/.test(value.source_sha256||"")||!["en","zh"].every(lang=>/^[a-f0-9]{64}$/.test(value.track_sha256?.[lang]||"")))throw Error("整片字幕包身份或格式不匹配");
 const en=root.VSCore.subtitleTrack(value.en,"en"),zh=root.VSCore.subtitleTrack(value.zh,"zh");
 if(!en.length||!zh.length||[...en,...zh].some(c=>c.start_ms<value.start_ms||c.end_ms>value.end_ms))throw Error("整片双语字幕包不完整");
 return {en,zh,start_ms:value.start_ms,end_ms:value.end_ms,coverage:value.coverage,source:"original_full_film"};
}
const api={isPone,isR2,isRevisionPath,validPath,readPack,submitSource,readCatalog,readMovieTracks};
root.VSStorage=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
