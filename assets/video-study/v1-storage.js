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
 const r=await fetch(project+"/functions/v1/video-study-source",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(145000)});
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
// A whole movie can reuse its already-published episode subtitle objects.
// Only the exact resource ID, public catalogue entries and immutable revision
// paths are accepted. The absolute movie clock is preserved.
async function readMovieTracks(id){
 if(!root.VSCore.movieResourceId(id))throw Error("电影资源ID不合法");
 const rows=(await readCatalog()).filter(x=>x.status==="published"&&x.movie_resource_id===id&&isRevisionPath(x.course_path));
 if(!rows.length)return null;
 rows.sort((a,b)=>a.episode_number-b.episode_number);
 const series=rows[0].series_id;
 if(!series||rows.some((r,i)=>r.series_id!==series||r.episode_number!==i+1||!Number.isSafeInteger(r.segment_start_ms)||!Number.isSafeInteger(r.segment_end_ms)||r.segment_start_ms<0||r.segment_end_ms<=r.segment_start_ms||!r.course_path.startsWith("/data/video-study/published/"+r.id+"/")||(i>0&&r.segment_start_ms!==rows[i-1].segment_end_ms)))throw Error("电影分集目录或时间轴不连续");
 const result={en:[],zh:[],episodes:rows.length,start_ms:rows[0].segment_start_ms,end_ms:rows.at(-1).segment_end_ms,errors:[]};
 const tracks={en:[],zh:[]};
 // Four episodes at a time; no full lesson downloads, no source re-scraping.
 for(let i=0;i<rows.length;i+=4)await Promise.all(rows.slice(i,i+4).map(async r=>{
  await Promise.all(["en","zh"].map(async lang=>{
   try{
    const path=r.course_path.replace(/course\.json$/,lang+".json");
    const cues=root.VSCore.subtitleTrack(await readJson(path),lang);
    if(!cues.length||cues.some(c=>c.start_ms<r.segment_start_ms||c.end_ms>r.segment_end_ms))throw Error("分集字幕超出时间轴");
    tracks[lang].push({episode:r.episode_number,cues});
   }catch{result.errors.push(lang+" EP"+r.episode_number);}
  }));
 }));
 for(const lang of ["en","zh"]){
  if(tracks[lang].length!==rows.length)continue; // Do not silently present a broken track as complete.
  const joined=[];
  for(const item of tracks[lang].sort((a,b)=>a.episode-b.episode)){
   for(const c of item.cues){
    const previous=joined.at(-1);
    // A Chinese cue clipped at the episode boundary may exist on both sides.
    if(previous&&previous.text===c.text&&previous.end_ms===c.start_ms&&c.start_ms===rows[item.episode-1].segment_start_ms)previous.end_ms=c.end_ms;
    else joined.push({...c});
   }
  }
  result[lang]=root.VSCore.subtitleTrack({language:lang,cues:joined},lang);
 }
 return result;
}
const api={isPone,isR2,isRevisionPath,validPath,readPack,submitSource,readCatalog,readMovieTracks};
root.VSStorage=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
