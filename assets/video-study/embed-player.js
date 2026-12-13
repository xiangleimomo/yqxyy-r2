/* Player.js advertised capabilities + read-only PLAYER_EVENT clock. */
(function(root){
function create(frame,source,onState,host=window){
 const origin=new URL(source).origin;
 let methods=new Set(),clock=false,playing=false,position=0,duration=0,rate=1,active=true,version="0.0.11";
 const snapshot=()=>({clock,playing,position,duration,rate,seek:methods.has("setCurrentTime"),play:methods.has("play"),pause:methods.has("pause")});
 const emit=()=>onState(snapshot());
 const post=(method,value,listener)=>{if(!active||!frame.contentWindow)return false;frame.contentWindow.postMessage(JSON.stringify({context:"player.js",version,method,...(value===undefined?{}:{value}),...(listener?{listener}:{})}),origin);return true};
 const numeric=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 const update=(event,t,d,r)=>{
  if(numeric(d)&&d>0)duration=d;
  if(numeric(t)&&(!duration||t<=duration+5)){position=t;clock=true;}
  if(numeric(r)&&r>0&&r<=4)rate=r;
  if(["play","playing"].includes(event))playing=true;
  if(["pause","paused","ended"].includes(event))playing=false;
  emit();
 };
 const onMessage=e=>{
  if(!active||e.source!==frame.contentWindow||e.origin!==origin)return;
  let m=e.data;if(typeof m==="string"){try{m=JSON.parse(m)}catch{return}}
  if(!m||typeof m!=="object")return;
  if(m.type==="PLAYER_EVENT"){const d=m.data;if(!d||!["play","playing","pause","paused","ended","timeupdate","seeked","ratechange"].includes(d.event))return;update(d.event,d.currentTime,d.duration,d.playbackRate);return;}
  if(m.context!=="player.js")return;
  if(m.event==="ready"){
   version=typeof m.version==="string"?m.version:"0.0.11";
   methods=new Set(Array.isArray(m.value?.methods)?m.value.methods.filter(x=>typeof x==="string"):[]);
   const events=new Set(Array.isArray(m.value?.events)?m.value.events:[]);
   for(const ev of ["timeupdate","play","pause","ended","seeked"])if(events.has(ev)&&methods.has("addEventListener"))post("addEventListener",ev,"yqxyy-"+ev);
   for(const [method,listener] of [["getDuration","yqxyy-duration"],["getCurrentTime","yqxyy-time"],["getPaused","yqxyy-paused"]])if(methods.has(method))post(method,undefined,listener);
   emit();return;
  }
  if(m.event==="getDuration"&&m.listener==="yqxyy-duration"){update("",undefined,m.value);return;}
  if(m.event==="getCurrentTime"&&m.listener==="yqxyy-time"){update("",m.value);return;}
  if(m.event==="getPaused"&&m.listener==="yqxyy-paused"&&typeof m.value==="boolean"){playing=!m.value;emit();return;}
  if(["timeupdate","play","pause","ended","seeked"].includes(m.event)&&m.listener==="yqxyy-"+m.event)update(m.event,m.value?.seconds,m.value?.duration);
 };
 host.addEventListener("message",onMessage);
 return {snapshot,command(command,value){const method={seek:"setCurrentTime",play:"play",pause:"pause"}[command];if(!method||!methods.has(method)||command==="seek"&&!numeric(value))return false;return post(method,value);},dispose(){active=false;host.removeEventListener("message",onMessage)}};
}
const api={create};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.VSEmbedPlayer=api;
})(typeof globalThis!=="undefined"?globalThis:this);
