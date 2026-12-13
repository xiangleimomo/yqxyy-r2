(() => {
 "use strict";
 const mark="YQX_LOCAL_MEDIA_V1",validId=id=>typeof id==="string"&&/^[a-f0-9]{32}$/.test(id),allowed=new Set(["https://yqxxyy.netlify.app","http://localhost:8888","http://127.0.0.1:8888"]);
 if(!allowed.has(location.origin)||location.pathname!=="/assets/video-study/")return;
 let pending=null;
 const post=(kind,extra={})=>{if(pending)window.postMessage({mark,channel:"extension",kind,id:pending.id,resourceId:pending.resourceId,...extra},location.origin);};
 window.addEventListener("message",async e=>{
  const d=e.data;if(e.source!==window||e.origin!==location.origin||d?.mark!==mark||d.channel!=="page"||!validId(d.id)||!["prepare","cancel"].includes(d.kind))return;
  if(d.kind==="cancel"){
   if(pending?.id!==d.id)return;
   pending=null;try{await chrome.runtime.sendMessage({kind:"cancel",id:d.id});}catch{}return;
  }
  if(typeof d.resourceId!=="string"||!/^[A-Za-z0-9_.-]{1,160}$/.test(d.resourceId))return;
  pending={id:d.id,resourceId:d.resourceId,sourcePage:typeof d.sourcePage==="string"?d.sourcePage:"",sourceLabel:String(d.sourceLabel||"").slice(0,120)};
  try{
   const result=await chrome.runtime.sendMessage({kind:"prepare",...pending,title:String(d.title||d.resourceId).slice(0,120)});
   if(pending?.id!==d.id)return;
   if(result?.ok)post("prepared");else post("error",{message:result?.message||"连接失败"});
  }catch{if(pending?.id===d.id)post("error",{message:"扩展已更新，请刷新页面"});}
 });
 chrome.runtime.onMessage.addListener((d,sender,reply)=>{
  if(sender.id!==chrome.runtime.id||d?.kind!=="deliver"||!pending||pending.id!==d.id||pending.resourceId!==d.resourceId||pending.sourcePage!==d.sourcePage)return;
  post("media",{url:d.url,sourcePage:d.sourcePage});pending=null;reply({ok:true});
 });
 window.addEventListener("pagehide",()=>{if(pending)chrome.runtime.sendMessage({kind:"cancel",id:pending.id}).catch(()=>{});pending=null;},{once:true});
})();
