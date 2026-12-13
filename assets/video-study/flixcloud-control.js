/* Scoped, user-started HTML5 playback controls. No media URL, network,
 * authentication, audio-track or access-control operations. */
(function(){
"use strict";
function install(win,appOrigin){
 const doc=win.document;
 if(win.parent===win||win.location.origin!=="https://flixcloud.cc"||!/^\/e\/[A-Za-z0-9]+\/?$/.test(win.location.pathname)||!/^https:\/\/[^/]+$/.test(appOrigin))return;
 const observed=new WeakSet();
 let session="",lastPing=0,timer=null,video=null,problem="";
 const now=()=>Date.now(),valid=n=>typeof n==="number"&&Number.isFinite(n);
 const notePlaying=e=>{if(e.target?.tagName==="VIDEO")observed.add(e.target)};
 doc.addEventListener("playing",notePlaying,true);
 const eligible=v=>{
  if(!v.isConnected||v.mediaKeys||!valid(v.duration)||v.duration<60||v.readyState<1)return false;
  const rect=v.getBoundingClientRect(),style=win.getComputedStyle(v);
  return rect.width>=80&&rect.height>=45&&style.display!=="none"&&style.visibility!=="hidden";
 };
 function findVideo(){
  const candidates=Array.from(doc.querySelectorAll("video")).filter(eligible);
  if(candidates.length!==1){video=null;return null}
  const v=candidates[0];
  if(!v.paused&&v.currentTime>0)observed.add(v);
  video=observed.has(v)?v:null;return video;
 }
 const respond=payload=>{
  if(session)win.parent.postMessage({type:"YQX_FLIX_STATE_V1",session,...payload},appOrigin);
 };
 function report(){
  if(!session)return;
  const v=findVideo();
  if(!v||!valid(v.currentTime)||v.currentTime<0||v.currentTime>v.duration+1){
   respond({available:false});return;
  }
  respond({available:true,currentTime:v.currentTime,duration:v.duration,paused:v.paused||v.ended,rate:v.playbackRate,seekable:!!v.seekable?.length,error:problem});
  problem="";
 }
 function detach(){
  if(timer!==null)win.clearInterval(timer);timer=null;session="";video=null;problem="";
 }
 function onMessage(e){
  if(e.source!==win.parent||e.origin!==appOrigin)return;
  const m=e.data;
  if(!m||m.type!=="YQX_FLIX_CONTROL_V1"||typeof m.session!=="string"||!/^[a-f0-9]{32}$/.test(m.session))return;
  if(m.command==="attach"){
   if(session!==m.session){detach();session=m.session}
   lastPing=now();
   if(timer===null)timer=win.setInterval(()=>{if(now()-lastPing>7000){detach();return}report()},400);
   report();return;
  }
  if(!session||m.session!==session)return;
  if(m.command==="detach"){detach();return}
  if(m.command==="state"){lastPing=now();report();return}
  const v=findVideo();
  if(!v)return report();
  try{
   switch(m.command){
    case "play":
     Promise.resolve(v.play()).then(()=>report(),()=>{problem="PLAY_REJECTED";report()});break;
    case "pause":v.pause();break;
    case "seek":{
     const t=m.value;
     if(!valid(t)||t<0||t>v.duration)break;
     const ranges=v.seekable;let allowed=false;
     for(let i=0;i<(ranges?.length||0);i++)if(t>=ranges.start(i)&&t<=ranges.end(i))allowed=true;
     if(allowed)v.currentTime=t;else problem="SEEK_NOT_AVAILABLE";
     break;
    }
    case "setRate":if(valid(m.value)&&m.value>=.5&&m.value<=2)v.playbackRate=m.value;break;
    default:return;
   }
  }catch{problem="CONTROL_REJECTED"}
  report();
 }
 win.addEventListener("message",onMessage);
 win.addEventListener("pagehide",()=>{detach();win.removeEventListener("message",onMessage);doc.removeEventListener("playing",notePlaying,true)},{once:true});
}
if(typeof module!=="undefined"&&module.exports)module.exports={install};
else install(window,"__YQX_APP_ORIGIN__");
})();