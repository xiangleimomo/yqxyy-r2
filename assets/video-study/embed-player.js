/* Official VidRift messages, experimental FlixCloud read-only getTime,
 * and existing Player.js advertised capabilities. No cross-origin DOM access. */
(function(root){
const policy=typeof module!=="undefined"&&module.exports?require("./embed-control-policy.js"):root.YQXEmbedControlPolicy;
function create(frame,source,onState,host=window,options={}){
 const playbackMode=["webview","protocol"].includes(options.playbackMode)?options.playbackMode:"auto";
 const url=new URL(source),origin=url.origin,knownProvider=policy?.match(origin,url.pathname),provider=origin==="https://embed.vidrift.net"?"VidRift":origin==="https://flixcloud.cc"?"FlixCloud":origin==="https://vidsrc.sh"?"VidSrc.sh":origin==="https://vidlink.pro"?"VidLink":origin==="https://vidfast.vc"?"VidFast":origin==="https://vidbolt.xyz"?"VidBolt":origin==="https://mapple.fun"?"MappleTV":origin==="https://autoembed.me"?"AutoEmbed":origin==="https://vaplayer.ru"?"VidAPI":origin==="https://vidnest.streamy.org.uk"?"VidNest":origin==="https://vidcore.org"?"VidCore":origin==="https://vidzen.fun"?"VidZen":knownProvider||"Player.js";
 const legacy=provider==="FlixCloud",nativeRoute=url.pathname+(url.search||""),nativeCommand=legacy?"YQX_FLIX_CONTROL_V1":"YQX_EMBED_CONTROL_V1",nativeState=legacy?"YQX_FLIX_STATE_V1":"YQX_EMBED_STATE_V1";
 const identity=(["VidRift","VidSrc.sh","VidAPI"].includes(provider)?/^\/embed\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?$/:provider==="MappleTV"?/^\/watch\/(movie|tv)\/(\d+)(?:-(\d+)-(\d+))?$/:provider==="AutoEmbed"?/^\/(movie|tv)\/tmdb\/(\d+)(?:-(\d+)-(\d+))?$/:["VidBolt","VidFast","VidLink","VidNest","VidZen"].includes(provider)?/^\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?$/:null)?.exec(url.pathname)||null;
 let methods=new Set(),clock=false,playing=false,position=0,duration=0,rate=1,active=true,version="0.0.11",ready=false,error="",lastEvent="",received=0,lastSample=0,seekPending=null;
 let timer=null,tick=null,nativeReady=false,nativeSeek=false,nativeSession="";
 const newNativeSession=()=>{
  if(playbackMode==="protocol"||!knownProvider||url.username||url.password||!/YQXYYAndroid\//i.test(host.navigator?.userAgent||"")||!host.crypto?.getRandomValues)return "";
  const bytes=new Uint8Array(16);host.crypto.getRandomValues(bytes);return Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
 };
 nativeSession=newNativeSession();
 const now=()=>Date.now();
 const numeric=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 const controls=()=>["VidRift","VidSrc.sh","VidBolt","VidFast"].includes(provider)&&ready&&clock&&!!identity&&!identityBlocked;
 let identityBlocked=false;
 const snapshot=()=>({provider,clock,playing,position,duration,rate,seek:nativeReady&&nativeSeek||controls()||methods.has("setCurrentTime"),play:nativeReady||controls()||methods.has("play"),pause:nativeReady||controls()||methods.has("pause"),rateControl:nativeReady||controls()&&["VidRift","VidSrc.sh"].includes(provider),nativeBridge:nativeReady,webviewCandidate:!!nativeSession,playbackMode,received,lastEvent,error,seekPending:seekPending!==null});
 const emit=()=>{if(active)onState(snapshot())};
 const send=m=>{if(!active||!frame.contentWindow)return false;frame.contentWindow.postMessage(m,origin);return true};
 const nativePost=(command,value)=>nativeSession&&send({type:nativeCommand,session:nativeSession,command,...(!legacy?{route:nativeRoute}:{}),...(value===undefined?{}:{value})});
 const post=(method,value,listener)=>send(JSON.stringify({context:"player.js",version,method,...(value===undefined?{}:{value}),...(listener?{listener}:{})}));
 const vidrift=(type,fields={})=>send({type:"vidrift:"+type,...fields});
 const update=(event,t,d,r)=>{
  if(numeric(d)&&d>0)duration=d;
  if(numeric(r)&&r>0&&r<=4)rate=r;
  if(numeric(t)&&(!duration||t<=duration+5)){
   if(seekPending!==null&&Math.abs(t-seekPending)>3&&(nativeReady||!["pause","paused","ended"].includes(event)))return;
   seekPending=null;position=t;clock=true;lastSample=now();
  }
  if(["play","playing"].includes(event))playing=true;
  if(["pause","paused","ended"].includes(event))playing=false;
  emit();
 };
 // Missing metadata is not a mismatch. Never accept an explicitly different title.
 const matchTitle=m=>{
  if(!identity)return "unknown";
  const expected={tmdbId:identity[2],mediaType:identity[1],...(identity[1]==="tv"?{season:identity[3],episode:identity[4]}:{})};
  const present=v=>v!==undefined&&v!==null&&v!=="";
  if(Object.entries(expected).some(([k,v])=>present(m[k])&&String(m[k]).toLowerCase()!==String(v).toLowerCase()))return "mismatch";
  return Object.keys(expected).every(k=>present(m[k]))?"match":"unknown";
 };
 const verify=m=>{
  const match=matchTitle(m);
  if(match==="mismatch"){identityBlocked=true;clock=false;ready=false;playing=false;error="影片或集数不一致";emit();return false;}
  if(match==="match"){identityBlocked=false;if(error==="影片或集数不一致")error="";}
  return !identityBlocked;
 };
 const onMessage=e=>{
  if(!active||e.source!==frame.contentWindow||e.origin!==origin)return;
  let m=e.data;if(typeof m==="string"){try{m=JSON.parse(m)}catch{return}}
  if(!m||typeof m!=="object")return;
  if(m.type===nativeState){
   if(!legacy&&m.route!==nativeRoute)return;
   if(identityBlocked)return;
   if(!nativeSession||m.session!==nativeSession)return;
   if(m.available!==true){
    if(nativeReady){nativeReady=nativeSeek=clock=playing=false;seekPending=null;error="";emit()}
    return;
   }
   if(!numeric(m.currentTime)||!numeric(m.duration)||m.duration<60||m.currentTime>m.duration+1||typeof m.paused!=="boolean")return;
   if(playbackMode==="auto"&&!legacy&&!nativeReady&&publicFull()){nativePost("detach");return;}
   nativeReady=true;nativeSeek=m.seekable===true;
   received++;lastEvent="WebView HTML5 state";
   error=["PLAY_REJECTED","SEEK_NOT_AVAILABLE","CONTROL_REJECTED"].includes(m.error)?m.error:"";
   if(error)seekPending=null;
   update(m.paused?"pause":"play",m.currentTime,m.duration,m.rate);return;
  }
  if(nativeReady||playbackMode==="webview")return;
  if(provider==="VidRift"&&typeof m.type==="string"&&m.type.startsWith("vidrift:")){
   // UI-only messages can omit film metadata. Do not disable the valid clock.
   if(!["vidrift:state","vidrift:progress","vidrift:paused","vidrift:unpaused","vidrift:ended","vidrift:command-error","vidrift:wont-play","vidrift:episode"].includes(m.type))return;
   if(!verify(m))return;
   received++;lastEvent=m.type;
   if(m.type==="vidrift:command-error"){error=String(m.reason||"command-error").slice(0,80);seekPending=null;emit();return;}
   if(m.type==="vidrift:wont-play"||m.type==="vidrift:episode"){ready=false;clock=false;playing=false;error="影片不可用或已切集";emit();return;}
   if(m.type==="vidrift:state"){
    if(matchTitle(m)==="match")ready=true;
    if(error==="not-ready"||error==="click-required"||error==="seek-unconfirmed")error="";
    update(m.paused===true?"pause":m.paused===false?"play":"",m.currentTime,m.duration,m.speed);return;
   }
   if(m.type==="vidrift:progress"){if(matchTitle(m)==="match")ready=true;update("play",m.currentTime,m.duration,m.speed);return;}
   if(["vidrift:paused","vidrift:unpaused","vidrift:ended"].includes(m.type)){
    if(m.type==="vidrift:unpaused"&&error==="click-required")error="";
    update(m.type==="vidrift:unpaused"?"play":"pause",m.currentTime,m.duration,m.speed);return;
   }
   return;
  }
  if(provider==="VidBolt"&&["ready","play","pause","timeupdate","durationchange","ended"].includes(m.type)){
   if(!verify(m))return;
   if(m.type==="ready")ready=true;
   if(m.type==="timeupdate"&&!numeric(m.time))return;
   received++;lastEvent=m.type;
   update(m.type,m.type==="timeupdate"?m.time:undefined,m.type==="durationchange"?m.duration:undefined,undefined);return;
  }
  if(["VidSrc.sh","AutoEmbed","VidAPI"].includes(provider)&&m.type==="PLAYER_EVENT"&&m.data?.player_info){
   const d=m.data,i=d.player_info,event={playing:"play",paused:"pause",completed:"ended",seeked:"seeked"}[d.player_status];
   if(!event||!numeric(d.player_progress)||!verify({tmdbId:i.tmdb,mediaType:i.mediaType,season:i.season,episode:i.episode}))return;
   if(matchTitle({tmdbId:i.tmdb,mediaType:i.mediaType,season:i.season,episode:i.episode})==="match")ready=true;
   received++;lastEvent=d.player_status;update(event,d.player_progress,d.player_duration,undefined);return;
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
  if(m.type==="PLAYER_EVENT"){
   const d=m.data;if(!d||!["play","playing","pause","paused","ended","timeupdate","seeked","ratechange"].includes(d.event))return;
   const idFields={tmdbId:d.tmdbId??d.mtmdbId,mediaType:d.mediaType,season:d.season,episode:d.episode};
   if(identity&&!verify(idFields))return;
   // VidFast controls are experimental: require matching film/episode and a real clock before enabling.
   if(provider==="VidFast"&&matchTitle(idFields)==="match"&&numeric(d.currentTime))ready=true;
   received++;lastEvent=d.event;update(d.event,d.currentTime,d.duration,d.playbackRate);return;
  }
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
 const publicFull=()=>clock&&!error&&(controls()||["play","pause","setCurrentTime"].every(m=>methods.has(m)));
 const probe=()=>{
  if(nativeSession&&(playbackMode==="webview"||nativeReady||legacy||!publicFull()))nativePost("attach");
  if(nativeReady||playbackMode==="webview")return !!nativeSession;
  if(provider==="VidRift")return vidrift("get-state");
  if(provider==="FlixCloud")return send({command:"getTime"});
  return !!nativeSession;
 };
 const loaded=()=>{methods.clear();nativeReady=nativeSeek=false;nativeSession=newNativeSession();identityBlocked=false;ready=clock=playing=false;position=duration=received=lastSample=0;seekPending=null;error=lastEvent="";emit();probe()};
 host.addEventListener("message",onMessage);
 frame.addEventListener?.("load",loaded);
 if(typeof host.setInterval==="function"&&(provider!=="Player.js"||nativeSession)){
  if(nativeSession||["VidRift","FlixCloud"].includes(provider))timer=host.setInterval(probe,provider==="VidRift"?2000:1500);
  tick=host.setInterval(()=>{
   if(!lastSample)return;
   const age=(now()-lastSample)/1000;
   if(nativeReady&&age>5){nativeReady=nativeSeek=clock=playing=false;seekPending=null;error="";emit();return;}
   if(age>12&&playing){if(clock){clock=false;playing=false;seekPending=null;emit()}return;}
   // Only interpolate VidRift's observed running clock, within its five-second reporting cadence.
   if(["VidRift","VidSrc.sh","AutoEmbed","VidAPI","MappleTV","VidBolt","VidFast","VidLink"].includes(provider)&&clock&&playing&&seekPending===null&&age<=5.5){
    const s=snapshot();s.position=Math.min(duration||Infinity,position+age*rate);onState(s);
   }
  },250);
 }
 return {snapshot,probe,command(command,value){
  if(nativeReady){
   if(command==="play"||command==="pause")return nativePost(command);
   if(command==="seek"&&nativeSeek&&numeric(value)&&value<=duration){
    seekPending=value;const ok=nativePost(command,value);if(!ok)seekPending=null;
    if(typeof host.setTimeout==="function")host.setTimeout(()=>{if(active&&seekPending===value){seekPending=null;error="seek-unconfirmed";emit();probe()}},4000);
    return ok;
   }
   if(command==="setRate"&&numeric(value)&&value>=.5&&value<=2)return nativePost(command,value);
   return false;
  }
  if(playbackMode==="webview")return false;
  if(provider==="VidBolt"&&controls()){
   if(command==="play"||command==="pause")return send({type:command});
   if(command==="seek"&&numeric(value))return send({type:"seek",time:Math.min(duration||value,value)});
  }
  if(provider==="VidFast"&&controls()){
   if(command==="play"||command==="pause")return send({command});
   if(command==="seek"&&numeric(value))return send({command:"seek",time:Math.min(duration||value,value)});
  }
  if(provider==="VidSrc.sh"&&controls()){
   if(command==="play"||command==="pause")return send({player:true,action:command});
   if(command==="seek"&&numeric(value))return send({player:true,action:"seek"+Math.round(Math.min(duration||value,value))});
   if(command==="setRate"&&numeric(value)&&value>=.25&&value<=4)return send({player:true,action:"rate",value});
  }
  if(provider==="VidRift"&&controls()){
   if(command==="seek"&&numeric(value)){seekPending=Math.min(duration||value,value);const target=seekPending;const ok=vidrift("resume",{currentTime:target});if(typeof host.setTimeout==="function")host.setTimeout(()=>{if(seekPending===target){seekPending=null;error="seek-unconfirmed";emit();probe()}},6500);return ok;}
   if(command==="play"||command==="pause")return vidrift(command);
   if(command==="setRate"&&numeric(value)&&value>=.25&&value<=4)return vidrift("set",{speed:value});
  }
  const method={seek:"setCurrentTime",play:"play",pause:"pause"}[command];if(!method||!methods.has(method)||command==="seek"&&!numeric(value))return false;return post(method,value);
 },dispose(){if(nativeSession)nativePost("detach");active=false;host.removeEventListener("message",onMessage);frame.removeEventListener?.("load",loaded);if(timer!==null)host.clearInterval(timer);if(tick!==null)host.clearInterval(tick)}};
}
const api={create};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.VSEmbedPlayer=api;
})(typeof globalThis!=="undefined"?globalThis:this);
