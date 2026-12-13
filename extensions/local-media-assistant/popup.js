"use strict";
const $=id=>document.getElementById(id);
let pending=null;
const say=message=>{$("notice").textContent=message};
function mediaUrl(raw){try{const u=new URL(raw);return raw.length<=8192&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/\.(m3u8|mp4)$/i.test(u.pathname)?u.href:null}catch{return null}}
function update(){const ok=!!pending&&$("authorized").checked;$("scan").disabled=!ok;$("send").disabled=!ok||!mediaUrl($("url").value.trim())}
$("authorized").onchange=update;$("url").oninput=update;
// Runs only after the extension action grants activeTab for the chosen page.
// Only direct URLs exposed by a visible media element or a publisher's
// explicit HLS/MP4 declaration are accepted. No hidden-frame or request interception.
function matchesSourcePage(actual,expected){
 if(!expected)return true;
 try{const a=new URL(actual),b=new URL(expected);return a.origin===b.origin&&a.pathname===b.pathname&&a.search===b.search}catch{return false}
}
function inspectMedia(){
 if(location.protocol!=="https:")return {error:"仅支持 HTTPS 授权片源。"};
 const videos=[...document.querySelectorAll("video")].filter(v=>{const r=v.getBoundingClientRect(),s=getComputedStyle(v);return r.width>=160&&r.height>=90&&s.visibility!=="hidden"&&s.display!=="none"&&!v.ended;});
 const playing=videos.filter(v=>!v.paused&&v.readyState>=2);
 const list=playing.length?playing:videos;
 if(list.length!==1)return {error:"请在当前标签页打开并播放一个明确的视频（不支持隐藏或跨域嵌入播放器）。"};
 const v=list[0];
 if(v.mediaKeys)return {error:"加密媒体不支持独立地址导入。"};
 const direct=[v.currentSrc,v.getAttribute("src"),...Array.from(v.querySelectorAll("source[src]"),x=>x.getAttribute("src"))];
 const urls=[];
 for(const raw of direct){try{if(!raw)continue;const u=new URL(raw,location.href);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/\.(m3u8|mp4)$/i.test(u.pathname)&&!urls.includes(u.href))urls.push(u.href)}catch{}}
 if(!urls.length)return {error:"播放器未公开独立 M3U8/MP4（例如 blob、受保护媒体或跨域 iframe）。请使用片源正式提供的直链。"};
 return {urls:urls.slice(0,8)};
}
$("scan").onclick=async()=>{
 if(!pending||!$("authorized").checked)return;
 $("scan").disabled=true;
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!Number.isInteger(tab?.id))throw Error("找不到当前标签页");
  if(!matchesSourcePage(tab.url,pending.sourcePage))throw Error("请返回当前课程所选片源标签页；若片源跳转，请核对后使用其正式提供的授权直链。");
  const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectMedia});
  if(!r?.result?.urls?.length)throw Error(r?.result?.error||"没有读取到可用地址");
  $("url").value=r.result.urls[0];say(r.result.urls.length>1?"检测到多个公开地址，已填入当前视频优先地址，请核对片源。":"读取成功，请核对影片版本后发送。");
 }catch(e){say(e.message||"当前页面不允许读取。");}
 finally{update()}
};
$("send").onclick=async()=>{
 const url=mediaUrl($("url").value.trim());if(!pending||!$("authorized").checked||!url)return;
 $("send").disabled=true;
 try{
  const r=await chrome.runtime.sendMessage({kind:"send",id:pending.id,authorized:true,url});
  if(!r?.ok)throw Error(r?.message||"发送失败");
  pending=null;$("url").value="";$("target").textContent="地址已发送";say("返回一起学英语标签页，查看播放器实际加载结果。");
 }catch(e){say(e.message||"发送失败");}finally{update()}
};
(async()=>{try{const r=await chrome.runtime.sendMessage({kind:"pending"});pending=r?.pending||null;$("target").textContent=pending?"当前课程："+pending.title+" · "+(pending.sourceLabel||pending.resourceId):"尚未连接课程，请在一起学英语网页点击连接本地播放助手。";}catch{say("扩展初始化失败，请重新加载。")}update()})();
