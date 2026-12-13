/* Official VidRift messages, experimental FlixCloud read-only getTime,
 * and existing Player.js advertised capabilities. No cross-origin DOM access. */
(function(root){
function create(frame,source,onState,host=window){
 const url=new URL(source),origin=url.origin,provider=origin==="https://embed.vidrift.net"?"VidRift":origin==="https://flixcloud.cc"?"FlixCloud":"Player.js";
 const identity=provider==="VidRift"?/^\/embed\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?$/.exec(url.pathname):null;
 let methods=new Set(),clock=false,playing=false,position=0,duration=0,rate=1,active=true,version="0.0.11",ready=false,error="",lastEvent="",received=0,lastSample=0,seekPending=null;
 let timer=null,tick=null;
 const now=()=>Date.now();
 const numeric=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 const controls=()=>provider==="VidRift"&&ready&&clock&&!error&&!!identity;
 const snapshot=()=>({provider,clock,playing,position,duration,rate,seek:controls()||methods.has("setCurrentTime"),play:controls()||methods.has("play"),pause:controls()||methods.has("pause"),rateControl:controls(),received,lastEvent,error,seekPending:seekPending!==null});
 const emit=()=>{if(active)onState(snapshot())};
 const send=m=>{if(!active||!frame.contentWindow)return false;frame.contentWindow.postMessage(m,origin);return true};
 const post=(method,value,listener)=>send(JSON.stringify({context:"player.js",version,method,...(value===undefined?{}:{value}),...(listener?{listener}:{})}));
 const vidrift=(type,fields={})=>send({type:"vidrift:"+type,...fields});
 const update=(event,t,d,r)=>{
  if(numeric(d)&&d>0)duration=d;
  if(numeric(r)&&r>0&&r<=4)rate=r;
  if(numeric(t)&&(!duration||t<=duration+5)){
   if(seekPending!==null&&Math.abs(t-seekPending)>3)return;
   seekPending=null;position=t;clock=true;lastSample=now();
  }
  if(["play","playing"].includes(event))playing=true;
  if(["pause","paused","ended"].includes(event))playing=false;
  emit();
 };
 const sameTitle=m=>!identity||String(m.tmdbId)===identity[2]&&m.mediaType===identity[1]&&(identity[1]!=="tv"||Number(m.season)===Number(identity[3])&&Number(m.episode)===Number(identity[4]));
 const onMessage=e=>{
  if(!active||e.source!==frame.contentWindow||e.origin!==origin)return;
  let m=e.data;if(typeof m==="string"){try{m=JSON.parse(m)}catch{return}}
  if(!m||typeof m!=="object")return;
  if(provider==="VidRift"&&typeof m.type==="string"&&m.type.startsWith("vidrift:")){
   if(!sameTitle(m)){clock=false;ready=false;playing=false;error="影片或集数不一致";emit();return;}
   received++;lastEvent=m.type;
   if(m.type==="vidrift:command-error"){error=String(m.reason||"command-error").slice(0,80);seekPending=null;emit();return;}
   if(m.type==="vidrift:wont-play"||m.type==="vidrift:episode"){ready=false;clock=false;playing=false;error="影片不可用或已切集";emit();return;}
   if(m.type==="vidrift:state"){
    ready=true;
    if(error==="not-ready"||error==="click-required")error="";
    update(m.paused===true?"pause":m.paused===false?"play":"",m.currentTime,m.duration,m.speed);return;
   }
   if(m.type==="vidrift:progress"){update("play",m.currentTime,m.duration,m.speed);return;}
   if(["vidrift:paused","vidrift:unpaused","vidrift:ended"].includes(m.type)){
    if(m.type==="vidrift:unpaused"&&error==="click-required")error="";
    update(m.type==="vidrift:unpaused"?"play":"pause",m.currentTime,m.duration,m.speed);return;
   }
   return;
  }
  if(provider==="FlixCloud"){
   // Only accept named time responses; never infer a clock from arbitrary numbers.
   const tag=m.type||m.event||m.command||m.action;
   if(["getTime","time","currentTime","timeupdate","timeUpdate","playerTime"].includes(tag)){
    const d=m.data&&typeof m.data==="object"?m.data:m;
    const t=d.currentTime??d.time??(typeof m.data==="number"?m.data:m.value);
    if(numeric(t)){
     received++;lastEvent=String(tag);
     const moving=clock&&t>position+.1;
     update(d.paused===true?"pause":d.paused===false||moving?"play":"pause",t,d.duration,d.playbackRate);return;
    }
   }
  }
  if(m.type==="PLAYER_EVENT"){const d=m.data;if(!d||!["play","playing","pause","paused","ended","timeupdate","seeked","ratechange"].includes(d.event))return;received++;lastEvent=d.event;update(d.event,d.currentTime,d.duration,d.playbackRate);return;}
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
 const probe=()=>{if(provider==="VidRift")return vidrift("get-state");if(provider==="FlixCloud")return send({command:"getTime"});return false};
 const loaded=()=>{methods.clear();ready=clock=playing=false;position=duration=received=lastSample=0;seekPending=null;error=lastEvent="";emit();probe()};
 host.addEventListener("message",onMessage);
 frame.addEventListener?.("load",loaded);
 if(typeof host.setInterval==="function"&&provider!=="Player.js"){
  timer=host.setInterval(probe,provider==="VidRift"?2000:1500);
  tick=host.setInterval(()=>{
   if(!lastSample)return;
   const age=(now()-lastSample)/1000;
   if(age>12){if(clock){clock=false;playing=false;seekPending=null;emit()}return;}
   // Only interpolate VidRift's observed running clock, within its five-second reporting cadence.
   if(provider==="VidRift"&&clock&&playing&&seekPending===null&&age<=5.5){
    const s=snapshot();s.position=Math.min(duration||Infinity,position+age*rate);onState(s);
   }
  },250);
 }
 return {snapshot,probe,command(command,value){
  if(provider==="VidRift"&&controls()){
   if(command==="seek"&&numeric(value)){seekPending=Math.min(duration||value,value);const target=seekPending;const ok=vidrift("resume",{currentTime:target});if(typeof host.setTimeout==="function")host.setTimeout(()=>{if(seekPending===target){seekPending=null;error="seek-unconfirmed";emit();probe()}},6500);return ok;}
   if(command==="play"||command==="pause")return vidrift(command);
   if(command==="setRate"&&numeric(value)&&value>=.25&&value<=4)return vidrift("set",{speed:value});
  }
  const method={seek:"setCurrentTime",play:"play",pause:"pause"}[command];if(!method||!methods.has(method)||command==="seek"&&!numeric(value))return false;return post(method,value);
 },dispose(){active=false;host.removeEventListener("message",onMessage);frame.removeEventListener?.("load",loaded);if(timer!==null)host.clearInterval(timer);if(tick!==null)host.clearInterval(tick)}};
}
const api={create};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.VSEmbedPlayer=api;
})(typeof globalThis!=="undefined"?globalThis:this);
