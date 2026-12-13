"use strict";
const allowed=new Set(["https://yqxxyy.netlify.app","http://localhost:8888","http://127.0.0.1:8888"]);
const key="pendingLocalMedia",ttl=600000;
const validId=id=>typeof id==="string"&&/^[a-f0-9]{32}$/.test(id);
const validResource=id=>typeof id==="string"&&/^[A-Za-z0-9_.-]{1,160}$/.test(id);
function trustedFrame(sender){try{const u=new URL(sender.url);return allowed.has(u.origin)&&u.pathname==="/assets/video-study/"&&Number.isInteger(sender.tab?.id)&&typeof sender.documentId==="string"}catch{return false}}
function mediaUrl(raw){try{if(typeof raw!=="string"||raw.length>8192)return null;const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/\.(m3u8|mp4)$/i.test(u.pathname)?u.href:null}catch{return null}}
function validSourcePage(raw){if(raw==="")return "";try{if(typeof raw!=="string"||raw.length>2048)return null;const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
async function getPending(){const p=(await chrome.storage.session.get(key))[key];if(!p||p.expires<=Date.now()){if(p)await chrome.storage.session.remove(key);return null}return p}
let queue=Promise.resolve();
chrome.runtime.onMessage.addListener((d,sender,reply)=>{
 const task=async()=>{
  if(sender.id!==chrome.runtime.id)return {ok:false};
  const fromPopup=sender.url===chrome.runtime.getURL("popup.html");
  if(d?.kind==="prepare"&&trustedFrame(sender)&&validId(d.id)&&validResource(d.resourceId)){
   const sourcePage=validSourcePage(d.sourcePage??"");if(sourcePage===null)return {ok:false,message:"片源入口无效"};
   const p={id:d.id,resourceId:d.resourceId,sourcePage,sourceLabel:String(d.sourceLabel||"").slice(0,120),title:String(d.title||d.resourceId).slice(0,120),tabId:sender.tab.id,documentId:sender.documentId,expires:Date.now()+ttl};
   await chrome.storage.session.set({[key]:p});return {ok:true};
  }
  const p=await getPending();
  if(d?.kind==="cancel"&&trustedFrame(sender)&&p?.id===d.id&&p.tabId===sender.tab.id&&p.documentId===sender.documentId){await chrome.storage.session.remove(key);return {ok:true}}
  if(d?.kind==="pending"&&fromPopup)return {ok:true,pending:p?{id:p.id,resourceId:p.resourceId,title:p.title,sourcePage:p.sourcePage,sourceLabel:p.sourceLabel}:null};
  if(d?.kind==="send"&&fromPopup){
   const url=mediaUrl(d.url);
   if(!p||p.id!==d.id||d.authorized!==true||!url)return {ok:false,message:"请求已过期或地址无效，请回到影片重新连接。"};
   const response=await chrome.tabs.sendMessage(p.tabId,{kind:"deliver",id:p.id,resourceId:p.resourceId,sourcePage:p.sourcePage,url},{documentId:p.documentId});
   if(!response?.ok)throw Error("课程页面已切换");
   await chrome.storage.session.remove(key);
   return {ok:true};
  }
  return {ok:false,message:"无有效连接"};
 };
 const result=queue.then(task);queue=result.catch(()=>{});
 result.then(reply,()=>reply({ok:false,message:"目标课程页面不可用，请重新连接。"}));return true;
});
chrome.tabs.onRemoved.addListener(tabId=>{queue=queue.then(async()=>{const p=await getPending();if(p?.tabId===tabId)await chrome.storage.session.remove(key)}).catch(()=>{});});
