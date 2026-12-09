(function(root){
"use strict";
const project="https://aswyecjfjayvrlijmwzl.supabase.co",key="sb_publishable_cvYDFPLXXh8GsjghlxT34w_g8js-pZ6",endpoint=project+"/functions/v1/video-study-storage";
const isPone=p=>typeof p==="string"&&/^https:\/\/u\.pone\.rs\/[A-Za-z0-9_-]+\.(?:json|txt)$/.test(p);
const isR2=p=>typeof p==="string"&&/^\/data\/video-study\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.json$/.test(p);
const validPath=p=>isR2(p)||isPone(p);
async function session(){
 try{const client=root.SFCloud?.client||root.parent?.SFCloud?.client;return (await client?.auth?.getSession())?.data?.session?.access_token||""}catch{return ""}
}
async function readPack(path){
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
 return root.VSCore.validate(await r.json());
}
async function upload(payload,token){
 if(!token)throw Error("请先登录管理员账号");
 const r=await fetch(endpoint,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(130000)});
 let d;try{d=await r.json()}catch{throw Error("课程存储服务异常 HTTP "+r.status)}
 if(!r.ok)throw Error(d.error||"课程存储失败 HTTP "+r.status);
 if(!validPath(d.path))throw Error("课程存储返回地址不合法");
 return d;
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
const api={isPone,isR2,validPath,readPack,upload,submitSource,readCatalog};
root.VSStorage=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
