(function app(){
"use strict";
const C=window.VSCore,M=window.VSMediaCore,$=id=>document.getElementById(id),video=$("video"),biliFrame=$("biliFrame"),content=$("content"),toolbar=$("toolbar"),tabs=["字幕","用法","单词","对话","跟读","测验"];
let course=null,tab="字幕",hls=null,mediaType="direct",mediaTime=0,mediaRate=1,mediaPlaying=false,active=-1,stopAt=null,loop=false,caption="both",wordFilter="all",wordSort="time",shadowScope="all",shadowAuto=false,shadowIndex=0,record=null,recordUrl="",running=false,session=null,quizOptions=[],quizChoice=null,pairLeft=null,pairRight=null,pairDone=[],pairMistake=false,quizFeedback=false,quizVersion=null,quizVideo=null,dictToken=0,noticeTimer=null,loading=0;
const local={get(k,f){try{if(course&&k.startsWith(key()+":"))return VSState.get(course.course.id,k.slice(key().length+1),f);return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){try{if(course&&k.startsWith(key()+":"))return VSState.save(course.course.id,k.slice(key().length+1),v);localStorage.setItem(k,JSON.stringify(v))}catch(e){notify("本地保存失败："+e.message)}}};
// The app's embedded lesson keeps a bounded viewport in both orientations.
const installedStudy=window.parent!==window&&(/YQXYYAndroid\//i.test(navigator.userAgent||"")||!!window.YQXStudyNative);
if(installedStudy)document.documentElement.classList.add("study-android-embedded");
const animationStudyMode=new URLSearchParams(location.search).get("animation")==="1"&&window.parent!==window;
const movieStudyMode=new URLSearchParams(location.search).get("movie")==="1"&&window.parent!==window;
const movieContext=movieStudyMode&&parent.location.origin===location.origin&&parent.MovieClassroom?.movieStudyContext?.frame===window.frameElement?parent.MovieClassroom.movieStudyContext:null;
const animationContext=animationStudyMode&&parent.location.origin===location.origin&&parent.YQXAnimationStudyContext?.frame===window.frameElement?parent.YQXAnimationStudyContext:null;
const directContext=movieContext||animationContext;
const viewingMode=!!directContext&&!movieContext?.lessonPack;
if(viewingMode)tabs.splice(1);
let runtimeTrackState={en:'idle',zh:'idle'},runtimeChunks={},animationWordRows=[],animationWordViews=new Map(),animationWordIndex=-1,animationWordRevision=0;
const studyRoute=()=>{try{return parent.location.hash.startsWith("#/video-study/")||!!movieContext&&parent.location.hash.startsWith("#/movie/")||!!animationContext&&parent.location.hash===animationContext.route}catch{return false}};
const bridgeMedia=()=>mediaType==="bilibili"||mediaType==="native-direct"||mediaType==="third-party";
let embedController=null,embedState={clock:false,seek:false,play:false,pause:false};
const thirdParty=()=>mediaType==="third-party";
const embedFullControl=()=>embedState.clock&&embedState.seek&&embedState.play&&embedState.pause;
function embedStatusText(){const name=(embedState.provider||"第三方播放器")+(embedState.nativeBridge?" · WebView控制":"");return name+" · "+(embedState.error?"接口提示："+embedState.error:embedFullControl()?"已收到进度，可请求播放控制":embedState.clock?"已收到进度，字幕自动跟随":(embedState.webviewCandidate?"等待正常播放后识别视频；可手动对时":"等待进度接口；可手动对时或切换线路"))+(embedState.clock?" · "+time(mediaTime*1000):"");}
function refreshEmbedStatus(){const b=document.getElementById("studyPlay");if(b&&thirdParty()){b.disabled=!(embedState.play&&embedState.pause);b.title=b.disabled?"请使用画面内播放控件":b.getAttribute("aria-label");}refreshDesktopEmbedControls();}
function refreshDesktopEmbedControls(){
 if(!thirdParty())return;
 const bar=document.getElementById("desktopEmbedControls");if(!bar)return;
 const play=bar.querySelector('[data-embed-control="play"]'),repeat=bar.querySelector('[data-embed-control="loop"]'),speed=bar.querySelector('[data-embed-control="rate"]');
 play.textContent=mobilePlaying()?"暂停":"播放";play.disabled=!(embedState.play&&embedState.pause);
 repeat.disabled=!embedFullControl()||!course?.subtitles?.length;repeat.textContent=mobileLoop?"单句循环：开":"单句循环：关";repeat.setAttribute("aria-pressed",String(mobileLoop));
 speed.disabled=!embedState.rateControl;
}
function desktopEmbedControls(){
 const bar=el("div","desktop-embed-controls");bar.id="desktopEmbedControls";
 for(const [key,label,fn] of [["play","播放",mobileTogglePlay],["loop","单句循环：关",()=>{mobileToggleLoop();refreshDesktopEmbedControls()}],["rate","倍速",mobileRateSheet]]){
  const b=button(label,fn);b.dataset.embedControl=key;bar.append(b);
 }
 bar.append(button("播放器设置",viewingSettingsSheet));return bar;
}
function startEmbeddedMovie(){
 const url=new URL(movieContext.url,location.href);if(url.protocol!=="https:"||url.username||url.password)throw Error("无效第三方播放器地址");
 nativeClose();mediaType="third-party";mediaTime=0;landscapeDuration=0;mediaPlaying=false;video.hidden=true;biliFrame.hidden=false;biliFrame.title="第三方播放器";biliFrame.referrerPolicy="no-referrer";biliFrame.allow="autoplay; fullscreen; encrypted-media; picture-in-picture";
 document.documentElement.classList.add("third-party-watch-mode");
 // Playback diagnostics and source switching live in settings, not over the video.
 if(movieContext.desktopWeb){
  const secured=movieContext.secureEmbed?.(biliFrame);
  if(!secured){biliFrame.hidden=true;embedState={clock:false,seek:false,play:false,pause:false,error:"已阻止不安全的第三方播放地址"};notify("已阻止不安全的第三方播放地址，请在设置中切换线路");movieContext.ready();refreshEmbedStatus();return;}
 }
 embedController=window.VSEmbedPlayer.create(biliFrame,url.href,state=>{
  const was=[embedState.clock,embedState.play,embedState.pause,embedState.seek,embedState.rateControl].join("|");embedState=state;mediaPlaying=state.playing;mediaRate=state.rate;landscapeDuration=state.duration;
  const capability=embedFullControl()?(state.nativeBridge?"WebView双向":"接口双向"):state.clock?"字幕跟随":state.error?"接口异常":"待检测";
  if(capability!==movieContext.lastCapability){movieContext.lastCapability=capability;movieContext.recordCapability?.(capability);}
  if(state.error){stopAt=null;loop=false;}
  if(state.clock&&!state.seekPending){mediaTime=state.position;syncSubtitleTime(mediaTime);}
  if(was!==[state.clock,state.play,state.pause,state.seek,state.rateControl].join("|"))mobileRenderControls();
  refreshEmbedStatus();mobileRefreshControls();
 },window,{playbackMode:movieContext.playbackMode});
 if(movieContext.desktopWeb)movieContext.addGuardControls?.(biliFrame.closest(".player"),biliFrame,()=>{
  embedController?.dispose();embedController=null;mediaPlaying=false;stopAt=null;loop=false;mobileLoop=false;embedState={clock:false,seek:false,play:false,pause:false,error:"播放器已关闭"};refreshEmbedStatus();
 });
 biliFrame.src=url.href;window.addEventListener("pagehide",()=>embedController?.dispose(),{once:true});
 movieContext.ready();refreshEmbedStatus();
 if(movieContext.lessonPack){const b=episodeBounds();if(b&&!embedFullControl())notify("本集 "+time(b[0])+" – "+time(b[1])+"；若线路未开放控制，请在播放器内定位");}
}
function setupWebLocal(){
 const panel=$("webLocalPanel"),status=$("webLocalStatus"),connect=$("webLocalConnect"),cancel=$("webLocalCancel");
 if(!movieContext?.localImport||nativeBridge)return;
 panel.hidden=false;
 const mark="YQX_LOCAL_MEDIA_V1",resourceId=movieContext.movieResourceId,sourcePage=movieContext.localSelected?.url||"",sourceLabel=movieContext.localSelected?.label||"授权直链";
 const picker=$("webLocalPick"),open=$("webLocalOpen");
 const candidates=movieContext.localCandidates||[];
 $("webLocalPickLabel").hidden=!candidates.length;
 candidates.forEach((s,n)=>{const o=document.createElement("option");o.value=String(n);o.textContent=s.label;picker.append(o);});
 picker.value=String(movieContext.localIndex||0);
 picker.onchange=()=>movieContext.chooseLocal(Number(picker.value));
 if(sourcePage){open.href=sourcePage;open.textContent="打开 "+sourceLabel;}
 let pending=null,timer=0,accepted=false;
 const send=(kind,id)=>window.postMessage({mark,channel:"page",kind,id,resourceId,sourcePage,sourceLabel,title:String(movieContext.meta?.title_zh||movieContext.meta?.title_en||resourceId).slice(0,120)},location.origin);
 const finish=()=>{clearTimeout(timer);pending=null;connect.disabled=false;cancel.hidden=true;open.hidden=true;picker.disabled=false;};
 connect.textContent=movieContext.localPlayback?"重新获取播放地址":"连接本地播放助手";
 status.textContent=movieContext.localPlayback?"已接收本地播放地址，播放是否成功以视频实际加载为准。":"本地动态直链 · 等待地址";
 connect.onclick=()=>{
  if(running||VSAuto.active())return notify("请先结束跟读");
  if(pending)return;
  if(!window.crypto?.getRandomValues){status.textContent="浏览器不支持安全会话";return;}
  accepted=false;
  pending=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
  connect.disabled=true;cancel.hidden=false;picker.disabled=true;
  status.textContent="正在检测 Chrome 扩展…";
  send("prepare",pending);
  timer=setTimeout(()=>{if(pending){send("cancel",pending);finish();status.textContent="未检测到扩展。请安装或重新加载扩展，再刷新网页。"}},2500);
 };
 cancel.onclick=()=>{if(pending)send("cancel",pending);finish();status.textContent="已取消等待。";};
 window.addEventListener("message",e=>{
  const d=e.data;if(e.source!==window||e.origin!==location.origin||d?.mark!==mark||d.channel!=="extension"||!pending||d.id!==pending||d.resourceId!==resourceId)return;
  if(d.kind==="prepared"){
   clearTimeout(timer);status.textContent=sourcePage?"扩展已连接，请打开所选片源，在该标签页使用扩展读取并发送地址。":"扩展已连接，请打开授权片源标签页。";open.hidden=!sourcePage;
   timer=setTimeout(()=>{if(pending)send("cancel",pending);finish();status.textContent="连接已过期，请重新连接。"},600000);
  }else if(d.kind==="error"){finish();status.textContent="扩展连接失败："+String(d.message||"请重试").slice(0,160);}
  else if(d.kind==="media"&&!accepted&&d.sourcePage===sourcePage){
   let u;try{u=new URL(d.url);if(u.protocol!=="https:"||u.username||u.password||u.port||! /\.(m3u8|mp4)$/i.test(u.pathname))throw Error()}catch{finish();status.textContent="扩展返回的地址不合法。";return;}
   accepted=true;finish();
   if(running||VSAuto.active()){status.textContent="请结束跟读后重新获取播放地址。";return;}
   status.textContent="已接收地址，正在切换自建播放器…";
   if(!movieContext.localImport({resourceId,sourcePage,url:u.href}))status.textContent="影片已切换，请重新连接。";
  }
 });
 window.addEventListener("pagehide",()=>{if(pending)send("cancel",pending);clearTimeout(timer);},{once:true});
 if(movieContext.localWaiting){video.hidden=true;biliFrame.hidden=true;}
 if(movieContext.localPlayback){
  video.addEventListener("playing",()=>{if(video.currentTime>0)status.textContent="本地直链正在播放";});
  video.addEventListener("timeupdate",()=>{if(!video.paused&&video.currentTime>0)status.textContent="本地直链正在播放";});
  video.addEventListener("error",()=>{status.textContent="本地直链播放失败：请确认地址有效、允许跨域及独立播放，或重新获取。";});
 }
}
function setupWebMovieSource(){
 const bar=$("webMovieSourceBar"),trigger=$("webMovieSource"),current=$("webMovieSourceCurrent");
 const sources=movieContext?.sources||[];
 const browser=!/YQXYYAndroid\/|YQXYYTV/i.test(navigator.userAgent||"");
 bar.hidden=!browser||!movieContext;
 trigger.disabled=!sources.length;
 current.textContent=sources.find(x=>x.selected)?.label||(!sources.length?"当前影片暂无备用线路":"选择播放线路");
 trigger.onclick=()=>embedSourceSheet();
}
function embedSourceSheet(){mobileSheet("播放源",body=>{
 const sources=movieContext?.sources||[];
 const modes=[["native","原生播放"],["webview","通用交互"],["protocol","专用接口"],["local","动态直链"],["direct","网页直链"],["embed","第三方备用"],["dub","英配备用"]].filter(([key])=>sources.some(x=>x.mode===key));
 const categorized=modes.length>0&&sources.every(x=>modes.some(([key])=>key===x.mode));
 let activeMode=sources.find(x=>x.selected)?.mode||modes[0]?.[0];
 function draw(){
  body.replaceChildren();
  if(categorized&&modes.length>1){
   const tabs=el("div","source-mode-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","播放模式");
   for(const [key,label] of modes){const b=button(label,()=>{activeMode=key;draw();});b.setAttribute("aria-pressed",String(activeMode===key));tabs.append(b);}
   body.append(tabs);
  }
  const visible=categorized?sources.filter(x=>x.mode===activeMode):sources;
  for(const x of visible){
   const b=mobileSheetRow(x.label,x.selected?["当前线路",x.hint].filter(Boolean).join(" · "):x.hint||"",()=>{if(x.disabled)return;$("studySheet").close();x.select()});
   b.disabled=!!x.disabled;
   if(x.selected)b.setAttribute("aria-current","true");body.append(b);
   if(x.native)body.append(mobileSheetRow(x.label+" · 原生模式","备用",()=>{$("studySheet").close();x.native()}));
  }
  if(movieContext.classicPlayback)body.append(mobileSheetRow("原播放界面","",movieContext.classicPlayback));
  if(movieContext.reloadEmbed)body.append(mobileSheetRow("重新加载当前线路","",movieContext.reloadEmbed));
  if(movieContext.prev)body.append(mobileSheetRow("上一集","",movieContext.prev));
  if(movieContext.next)body.append(mobileSheetRow("下一集","",movieContext.next));
 }
 draw();
})}
function embedTimeSheet(){mobileSheet("手动字幕对时",body=>{
 const input=el("input");input.type="text";input.inputMode="decimal";input.placeholder="当前视频时间（秒或 分:秒）";input.value=time(mediaTime*1000);
 body.append(note("没有收到可靠的第三方播放进度时，可按播放器显示的时间定位字幕。不会改变视频本身的进度。"),input,button("定位字幕",()=>{
  const raw=input.value.trim();if(!/^\d+(?::[0-5]?\d){0,2}(?:\.\d+)?$/.test(raw))return notify("请输入有效时间");
  const seconds=raw.split(":").reduce((a,b)=>a*60+Number(b),0);if(!Number.isFinite(seconds)||seconds<0)return notify("请输入有效时间");
  mediaTime=seconds;syncSubtitleTime(seconds);const idx=course.subtitles.findIndex(c=>c.end_ms>(seconds-subtitleOffset)*1000);if(idx>=0)mobileSelect(idx);$("studySheet").close();
 },"primary"));
})}
const nativeBridge=window.YQXStudyNative||null,nativeSlot=$("nativePlayerSlot"),nativeLogin=$("nativeLogin"),nativeAccount=$("nativeAccount"),nativeLogout=$("nativeLogout");let nativeActive=false,nativeReady=false,nativeSeekPending=null,nativeIdentity="",nativeSource="",nativeResolution="",directSubtitleAttempt=0,movieActivated=false,subtitleDiagnostics=[],nativeTextTracks=[],subtitleOffset=0,animationTracksPending=false;
function nativeLabel(){nativeAccount.textContent=[nativeIdentity,nativeSource,nativeResolution].filter(Boolean).join(" · ")}
function nativeSend(message){try{nativeBridge?.postMessage(JSON.stringify(message))}catch{notify("原生播放器通信失败")}}
function openStudyCast(){
 if(!nativeActive||!nativeReady)return notify("请先加载原生视频再投屏");
 $("studySheet").close();
 nativeSend({action:"command",command:"cast"});
}
function nativeClose(){directSubtitleAttempt=0;nativeTextTracks=[];subtitleDiagnostics=[];runtimeChunks={};runtimeTrackState={en:"idle",zh:"idle"};if(nativeActive)nativeSend({action:"close"});nativeActive=false;nativeReady=false;nativeSeekPending=null;nativeSlot.hidden=true;if(nativeLogin)nativeLogin.hidden=true;if(nativeLogout)nativeLogout.hidden=true;nativeIdentity=nativeSource=nativeResolution="";if(nativeAccount)nativeAccount.textContent=""}
function nativeLayout(){
 if(!nativeActive)return;
 try{
  const frameEl=window.frameElement;
  if(!frameEl||!frameEl.isConnected)return;
  const box=nativeSlot.getBoundingClientRect(),frame=frameEl.getBoundingClientRect(),topW=parent.innerWidth,topH=parent.innerHeight;
  const x=frame.left+box.left,y=frame.top+box.top,w=box.width,h=box.height,epsilon=2;
  // Allow only sub-pixel rounding, never draw a partly off-screen native overlay.
  const show=!document.hidden&&!nativeSlot.hidden&&!document.querySelector("dialog[open]")&&!$("sources").open&&
   !parent.document.body.classList.contains("sf-landscape-nav-open")&&studyRoute()&&
   [x,y,w,h,topW,topH].every(Number.isFinite)&&w>1&&h>1&&topW>0&&topH>0&&
   x>=-epsilon&&y>=-epsilon&&x+w<=topW+epsilon&&y+h<=topH+epsilon&&
   box.left>=-epsilon&&box.top>=-epsilon&&box.right<=innerWidth+epsilon&&box.bottom<=innerHeight+epsilon;
  nativeSend({action:"layout",x,y,w,h,viewport:topW,viewportHeight:topH,show,landscape:studyFullscreen,...(studyFullscreen?{captionEn:["both","en"].includes(landscapePrefs.language)?$("landscapeEn").textContent.slice(0,800):"",captionZh:["both","zh"].includes(landscapePrefs.language)?$("landscapeZh").textContent.slice(0,800):"",captionFont:landscapePrefs.font,captionPosition:landscapePrefs.position,captionAlpha:landscapePrefs.alpha,captionColor:landscapePrefs.color,controlsVisible:landscapeControls}:{})});
 }catch{
  // Rotation can briefly invalidate the iframe geometry. Hide for this frame,
  // do not release the player or discard its playback position.
  nativeSend({action:"layout",show:false});
 }
}
if(nativeBridge){nativeLogin.onclick=()=>nativeSend({action:"login"});nativeLogout.onclick=()=>{if(confirm("退出本机B站账号并切换游客MP4播放？"))nativeSend({action:"logout"})};nativeBridge.onmessage=e=>{if(!nativeActive)return;try{const d=JSON.parse(e.data);if(d.event==="login_required"){nativeReady=false;nativeLogin.hidden=false;nativeLogout.hidden=false;nativeLogin.textContent="登录B站账号";nativeIdentity=d.message||"登录状态待核验";nativeLabel();$("mediaStatus").textContent="暂无法核验登录"}else if(d.event==="guest_mode"){nativeLogin.hidden=false;nativeLogout.hidden=true;nativeLogin.textContent="登录B站账号";nativeIdentity="游客模式";nativeLabel()}else if(d.event==="login_verified"){nativeLogin.hidden=false;nativeLogout.hidden=false;nativeLogin.textContent="切换B站账号";nativeIdentity="B站已核验登录";nativeLabel()}else if(d.event==="login_return"){nativeAccount.textContent="正在重新核验";const url=course?.media?.bilibili_url;if(url)setBiliSource(url)}else if(d.event==="login_cancelled"){notify("未完成登录，保留当前播放模式")}else if(d.event==="source"){nativeSource=d.mode+" · 请求1080P(QN"+(d.requested_qn||80)+") · 返回QN"+(d.returned_qn||"未知")+" · 播放QN"+d.qn;nativeLabel()}else if(d.event==="resolution"){nativeResolution="实际 "+d.width+"×"+d.height;nativeLabel()}else if(d.event==="ready"){nativeReady=true;landscapeDuration=Number(d.duration)/1000;$("mediaStatus").textContent="原生播放已就绪";if(movieContext&&!movieActivated&&mediaType==="native-direct"){if(!Number.isFinite(landscapeDuration)||(Number.isFinite(movieContext.duration)&&Math.abs(landscapeDuration-movieContext.duration)>Math.max(15,movieContext.duration*.05))||(episodeBounds()&&episodeBounds()[1]>d.duration+1000)){nativeClose();movieContext.failed();return}movieActivated=movieContext.ready();if(!movieActivated){nativeClose();return}if(movieContext.lessonPack&&episodeBounds()){const b=episodeBounds();playVideoRange(b[0],b[1])}else{if(movieContext.position>0&&movieContext.position<landscapeDuration-1)biliCommand("seek",movieContext.position);biliCommand("play")}requestAnimationFrame(nativeLayout)}else if(!movieContext&&episodeBounds())positionEpisode();if(course?.subtitles?.at(-1)?.end_ms>d.duration+1000)$("mediaStatus").textContent="视频与课程字幕时长可能不匹配，请核验版本";if(mediaType==="native-direct"&&directSubtitleAttempt===0&&!animationTracksPending&&!movieContext?.lessonPack&&/\.m3u8(?:[?#]|$)/i.test(course?.media?.video_url||"")){directSubtitleAttempt=1;requestNativeTracks()}}else if(d.event==="fullscreen"){toggleStudyFullscreen()}else if(d.event==="controller"){if(studyFullscreen&&nativeActive)setLandscapeControls(d.visible===true)}else if(d.event==="time"){mediaTime=d.position/1000;mediaPlaying=d.playing;if(nativeSeekPending!==null){if(Math.abs(mediaTime-nativeSeekPending)<1){nativeSeekPending=null}else return}if(nativeReady)syncSubtitleTime(mediaTime);mobileRefreshControls()}else if(d.event==="error"){nativeReady=false;mediaPlaying=false;$("mediaStatus").textContent=d.message||"原生播放失败";if(movieContext){nativeClose();movieContext.failed()}else if(animationContext){const choices=animationContext.choices||[],next=choices.findIndex(x=>x.url===course?.media?.video_url)+1;if(next>0&&next<choices.length){notify("当前线路失败，尝试 "+choices[next].label);setMedia(choices[next].url)}else notify("动画视频线路加载失败，请切换线路重试")}}else if(d.event==="direct_tracks"){nativeTextTracks=Array.isArray(d.tracks)?d.tracks:[];}else if(d.event==="direct_cc_begin"){runtimeChunks[d.language]=[];runtimeTrackState[d.language]="reading";refreshRuntimeStatus();}else if(d.event==="direct_cc_chunk"){if(["en","zh"].includes(d.language)&&Array.isArray(runtimeChunks[d.language])&&Array.isArray(d.cues)&&runtimeChunks[d.language].length+d.cues.length<=20000)runtimeChunks[d.language].push(...d.cues);}else if(d.event==="direct_cc_end"){const lang=d.language;if(!["en","zh"].includes(lang))return;const rows=runtimeChunks[lang]||[];delete runtimeChunks[lang];subtitleDiagnostics.push(...(Array.isArray(d.diagnostics)?d.diagnostics:[]));try{if(rows.length&&!(course.sourceTracks?.[lang]?.length||course.subtitles?.some(c=>c[lang])))applyImportedCues(rows,lang);runtimeTrackState[lang]=rows.length?"loaded":"missing";}catch(err){runtimeTrackState[lang]="error";subtitleDiagnostics.push({language:lang,status:"界面转换失败："+String(err.message||err)})}refreshRuntimeStatus();}else if(d.event==="direct_cc"){subtitleDiagnostics.push(...(Array.isArray(d.diagnostics)?d.diagnostics:[]));for(const lang of ["en","zh"]){const track=d.tracks?.find(t=>t.language===lang);if(track?.cues?.length&&!(course.sourceTracks?.[lang]?.length||course.subtitles?.some(c=>c[lang])))applyImportedCues(track.cues,lang)}$("mediaStatus").textContent=trackStatus();if(directContext)$("meta").textContent=trackStatus();render();notify(trackStatus());}else if(d.event==="cc"){for(const t of d.tracks||[]){applyImportedCues(t.cues,t.language)}notify(d.tracks?.length?"已读取字幕":"未取得英文或中文字幕")}else if(d.event==="cc_error")notify(d.message||"字幕读取失败")}catch{}};setInterval(nativeLayout,200);window.addEventListener("pagehide",nativeClose);window.addEventListener("resize",nativeLayout)}
const key=()=>`vs-v1:${course?.course.id||"none"}`,user=()=>local.get(key()+":user",{sentences:[],words:[],known:[],speech:{},review:[]}),saveUser=u=>local.set(key()+":user",u);
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n}
function button(txt,fn,cls=""){const b=el("button",cls,txt);b.type="button";b.onclick=fn;return b}
function row(...nodes){const x=el("div","row");x.append(...nodes);return x}
function note(txt,cls="muted"){return el("div",cls,txt)}
function notify(txt){$("notice").textContent=txt;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$("notice").textContent="",3800)}
function time(ms){let s=Math.floor(ms/1000);return `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`}
function select(items,value,cb){let s=el("select");items.forEach(([v,t])=>{let o=el("option","",t);o.value=v;s.append(o)});s.value=value;s.onchange=()=>cb(s.value);return s}
function idsRows(ids){return (ids||[]).map(id=>course.subtitles.find(c=>c.id===id)).filter(Boolean).sort((a,b)=>a.start_ms-b.start_ms)}
function bounds(ids){let a=idsRows(ids);return a.length?[a[0].start_ms,a[a.length-1].end_ms]:null}
function ensureDraftCourse(){if(!course){const id="draft-"+Date.now();course={schemaVersion:"1.0",status:"draft",course:{id,title_en:"Video study",title_zh:"临时课程",series:"视频精学"},media:{},subtitles:[],words:[],grammar:[],quiz:[],quiz_fallbacks:[]}}return course}
function currentTime(){return bridgeMedia()?mediaTime:video.currentTime}
function playbackDuration(){return bridgeMedia()?landscapeDuration:video.duration}
 function shiftedRange(start,end){return C.shiftTimeRange(start,end,subtitleOffset,playbackDuration())}
 function episodeBounds(){const b=C.episodeBounds(course);return b?shiftedRange(...b):null}
function clampEpisodeTime(seconds){const b=episodeBounds();return b?Math.min(b[1]/1000,Math.max(b[0]/1000,seconds)):seconds}
function positionEpisode(){const b=episodeBounds();if(!b)return;if(bridgeMedia())biliCommand("seek",b[0]/1000);else try{video.currentTime=b[0]/1000}catch{}}
function pauseMedia(){if(thirdParty()){embedController?.command("pause");return}if(bridgeMedia()){mediaPlaying=false;biliCommand("pause")}else video.pause()}
function playRange(start,end){return playVideoRange(...shiftedRange(start,end))}
 function playVideoRange(start,end){if(thirdParty()&&!embedFullControl()){notify("当前第三方播放器未开放完整跳转控制，请在画面内操作");return false}if(!(end>start)){notify("偏移后的片段超出视频范围，请调整字幕偏移");return false}if(bridgeMedia()){if(nativeActive&&!nativeReady){notify("播放器尚未就绪");return false}stopAt=end/1000;loop=false;mediaPlaying=true;biliCommand("seek",start/1000);if(nativeActive||thirdParty())biliCommand("play");return true}if(!video.currentSrc&&!video.getAttribute("src")){notify("请先加载可播放视频");return false}try{loop=false;stopAt=end/1000;video.currentTime=start/1000;video.play().catch(()=>notify("播放失败，请点击播放器或更换视频源"));return true}catch{notify("视频时间轴尚未就绪");return false}}
function playCue(c){return playRange(c.start_ms,c.end_ms)}
function biliCommand(command,value){if(thirdParty())return embedController?.command(command,value)||false;if(nativeActive){if(command==="seek"){nativeSeekPending=Number(value);setTimeout(()=>{if(nativeSeekPending===Number(value))nativeSeekPending=null},2000)}nativeSend({action:"command",command,value});return;}if(!biliFrame?.contentWindow)return notify("B站播放器尚未加载");window.postMessage({__yqx:"YQX_BILI_BRIDGE_V1",frame:"bilibili",command,value,requestId:String(Date.now())},"*")}
function setBiliSource(url){landscapeDuration=0;let src,x;try{x=M.identifySource(url);if(x.type!=="bilibili")throw Error("不是 B站视频链接");src="https://player.bilibili.com/player.html?bvid="+encodeURIComponent(x.bvid)+"&p="+x.p+"&autoplay=0&high_quality=1&danmaku=0"}catch(e){return notify(e.message)}ensureDraftCourse();const sourceUrl="https://www.bilibili.com/video/"+x.bvid+"/?p="+x.p;const {video_url:oldVideoUrl,...media}=course.media||{};course.media={...media,bilibili_url:sourceUrl};$("videoUrl").value=sourceUrl;$("mediaStatus").dataset.bvid=x.bvid;$("mediaStatus").dataset.page=String(x.p);stopAt=null;loop=false;mediaPlaying=false;mediaTime=0;hls?.destroy();hls=null;video.pause();video.removeAttribute("src");video.load();video.hidden=true;mediaType="bilibili";if(nativeBridge&&window.parent!==window&&window.parent.location.hash.startsWith("#/video-study/")){biliFrame.hidden=true;biliFrame.removeAttribute("src");nativeActive=true;nativeReady=false;nativeSlot.hidden=false;nativeLogin.hidden=true;nativeLogout.hidden=true;nativeIdentity=nativeSource=nativeResolution="";nativeAccount.textContent="正在核验B站登录";nativeSend({action:"load",bvid:x.bvid,part:x.p});nativeLayout();$("mediaStatus").textContent="正在加载原生播放器…";return true}nativeClose();if(/YQXYYAndroid\//i.test(navigator.userAgent||"")){biliFrame.hidden=true;biliFrame.removeAttribute("src");$("mediaStatus").textContent="当前APP不支持原生双模式播放，请更新APP后使用B站视频精学";return false}biliFrame.hidden=false;biliFrame.src=src;$("mediaStatus").textContent="B站嵌入播放；安装 extensions/bili-subtitle-bridge 扩展后可启用逐句跳转、进度同步和自动跟读。";return true}
function setMedia(url){if(!url)return;landscapeDuration=0;nativeClose();let u;try{u=new URL(url,location.href);if(!["http:","https:"].includes(u.protocol))throw Error()}catch{return notify("请输入有效的视频直链")}ensureDraftCourse();const {bilibili_url:oldBilibiliUrl,...media}=course.media||{};course.media={...media,video_url:u.href};$("videoUrl").value=u.href;stopAt=null;loop=false;mediaPlaying=false;mediaTime=0;biliFrame.hidden=true;biliFrame.src="";video.hidden=false;mediaType="direct";video.pause();hls?.destroy();hls=null;video.removeAttribute("src");video.load();$("mediaStatus").textContent="正在加载视频源…";if(nativeBridge&&window.parent!==window&&studyRoute()){if(u.protocol!=="https:"||! /\.(m3u8|mp4)$/i.test(u.pathname)){notify("APP直链仅支持HTTPS M3U8 / MP4");return false}video.hidden=true;mediaType="native-direct";nativeActive=true;nativeReady=false;nativeSlot.hidden=false;nativeLogin.hidden=true;nativeLogout.hidden=true;nativeIdentity="ExoPlayer";nativeSource=/\.m3u8$/i.test(u.pathname)?"HLS":"MP4";nativeLabel();const preparedOffer=movieContext?.preparedOffer;if(movieContext)movieContext.preparedOffer=null;nativeSend({action:"load_direct",url:u.href,englishDub:!!movieContext?.englishDub,autoplay:!movieContext&&!episodeBounds(),...(Number.isSafeInteger(preparedOffer)&&preparedOffer>0?{preparedOffer}:{})});nativeLayout();return true}if(/\.m3u8(?:[?#]|$)/i.test(u.href)&&!video.canPlayType("application/vnd.apple.mpegurl")){if(!window.Hls?.isSupported())return $("mediaStatus").textContent="设备不支持 HLS";hls=new Hls();hls.loadSource(u.href);hls.attachMedia(video);hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal){$("mediaStatus").textContent="HLS 播放失败，请更换可用直链";if(movieContext?.localPlayback)$("webLocalStatus").textContent="HLS 播放失败：请检查跨域许可、地址有效期或更换授权来源。";}})}else video.src=u.href}
video.addEventListener("loadedmetadata",()=>{$("mediaStatus").textContent="";if(episodeBounds())positionEpisode();if(course?.subtitles?.at(-1)?.end_ms>video.duration*1000+1000)$("mediaStatus").textContent="视频时长与字幕不一致，请核验版本"});
video.addEventListener("error",()=>{$("mediaStatus").textContent="视频无法加载，请检查来源"});video.addEventListener("play",()=>{mediaPlaying=true;mobileRefreshControls()});video.addEventListener("pause",()=>{mediaPlaying=false;mobileRefreshControls()});video.addEventListener("ended",()=>{mediaPlaying=false;mobileRefreshControls()});
let sourceZhPreviews=null,sourceZhLiveRow=null;
function refreshSubtitlePreviews(){sourceZhPreviews=Array.isArray(course?.sourceTracks?.zh)?C.subtitlePreviews(course.subtitles,course.sourceTracks.zh):null;sourceZhLiveRow=null}
function previewChinese(c,i){return sourceZhPreviews?sourceZhPreviews[i]||"":c.zh||""}
function updateChineseCaption(node,value){
 const text=String(value||"");
 if(node.dataset.captionValue===text)return;
 node.dataset.captionValue=text;
 const masked=node.dataset.captionMode==="mask";
 node.replaceChildren();node.classList.toggle("caption-zh-masked",masked&&!!text);
 if(masked&&text){const mask=button("",e=>{e.stopPropagation();if(mobilePlaying()){mobilePlaySentence(Number(node.dataset.subtitleZh));return}node.classList.remove("caption-zh-masked");node.textContent=text},"caption-zh-mask");mask.setAttribute("aria-label","显示本句翻译");const hidden=el("span","caption-mask-ink",text);hidden.setAttribute("aria-hidden","true");mask.append(hidden);node.append(mask)}else node.textContent=text
}
function subtitleChinese(c,i){const node=el("div","zh");node.dataset.subtitleZh=String(i);node.dataset.captionMode=phoneStudy()?mobilePrefs.zh:"show";updateChineseCaption(node,previewChinese(c,i));return node}
function maskedEnglish(c,i){
 const node=el("div","en caption-en-masked");for(const part of C.captionWords(c.en)){if(/^\s+$/u.test(part)){node.append(document.createTextNode(part));continue}const b=button("",e=>{e.stopPropagation();if(mobilePlaying()||active!==i){mobilePlaySentence(i);return}if(b.classList.contains("revealed")){lookup(part.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9’']+$/g,"")||part);return}b.classList.add("revealed");b.setAttribute("aria-label",part);b.firstChild.removeAttribute("aria-hidden")},"caption-word-mask");b.setAttribute("aria-label","显示单词");const hidden=el("span","caption-mask-ink",part);hidden.setAttribute("aria-hidden","true");b.append(hidden);node.append(b)}return node
}
function syncSourceChinese(t,index=active){
 if(tab!=="字幕"||!sourceZhPreviews||!Number.isFinite(t))return;
 const next=index>=0?content.querySelector('[data-subtitle-zh="'+index+'"]'):null;
 if(sourceZhLiveRow&&sourceZhLiveRow!==next){const old=Number(sourceZhLiveRow.dataset.subtitleZh);updateChineseCaption(sourceZhLiveRow,sourceZhPreviews[old]||"")}
 sourceZhLiveRow=next;if(next){const text=C.subtitleTextAt(course.sourceTracks.zh,(t-subtitleOffset)*1000);updateChineseCaption(next,text)}
}
function syncSubtitleTime(t){const segment=episodeBounds();if(segment&&mobilePlaying()&&t>=segment[1]/1000&&(!thirdParty()||embedState.pause)){pauseMedia();stopAt=null;loop=false;return}if(segment&&mobilePlaying()&&t<segment[0]/1000-.25&&(!thirdParty()||embedState.seek)){positionEpisode();return}if(animationContext)paintAnimationList(t);if(studyFullscreen&&landscapeLoopIndex>=0&&mobilePlaying()){const c=course?.subtitles[landscapeLoopIndex];if(c&&t>=c.end_ms/1000+subtitleOffset){landscapeSeek(Math.max(0,c.start_ms/1000+subtitleOffset));landscapeUpdate(Math.max(0,c.start_ms/1000+subtitleOffset));return}}if(stopAt!=null&&t>=stopAt){if(loop&&course?.subtitles[shadowIndex]){if(bridgeMedia())biliCommand("seek",Math.max(0,course.subtitles[shadowIndex].start_ms/1000+subtitleOffset));else video.currentTime=Math.max(0,course.subtitles[shadowIndex].start_ms/1000+subtitleOffset);if((phoneStudy()||thirdParty())&&tab==="字幕"&&mobileLoop)return}else{pauseMedia();stopAt=null}}if(!course)return;if(studyFullscreen)landscapeUpdate(t);const i=course.subtitles.findIndex(c=>(t-subtitleOffset)*1000>=c.start_ms&&(t-subtitleOffset)*1000<c.end_ms);if((phoneStudy()||thirdParty())&&tab==="字幕"){mobileRefreshControls();if(i<0){syncSourceChinese(t);return}mobileSelected=i}syncSourceChinese(t,i);if(i===active)return;active=i;if(tab==="字幕"){content.querySelector(".sub.active")?.classList.remove("active");const n=content.querySelector(`[data-index="${i}"]`);if(n){n.classList.add("active");if(!phoneStudy()||mobilePrefs.follow)scrollStudyCard(n,phoneStudy()?"center":"nearest","smooth")}}}video.addEventListener("timeupdate",()=>{if(mediaType==="direct")syncSubtitleTime(video.currentTime)});
biliFrame.addEventListener("load",()=>{if(bridgeMedia())biliCommand("getTime")});window.addEventListener("message",e=>{if(e.source!==window||e.origin!==location.origin||!e.data||e.data.__yqx!=="YQX_BILI_BRIDGE_V1"||e.data.channel!=="bili-frame")return;const event=e.data.event;if(event==="play"||event==="playing")mediaPlaying=true;else if(event==="pause"||event==="paused"||event==="ended")mediaPlaying=false;if(event==="ratechange"||event==="rate")mediaRate=Number(e.data.value)||mediaRate;if(typeof e.data.value==="number"){mediaTime=e.data.value;if(["time","timeupdate","seeked","pause","paused","play","playing"].includes(event))syncSubtitleTime(mediaTime)}if(event==="unavailable"||event==="error")$("mediaStatus").textContent="B站播放器联动失败："+String(e.data.value||"播放器未就绪")});
function speech(text,lang="en-US"){if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){notify("设备不支持词典发音");return false}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang;speechSynthesis.speak(u);return true}
function wordFor(t){let n=C.norm(t).join(" ");return course?.words.find(w=>[w.lemma,w.surface].some(v=>C.norm(v).join(" ")===n))}
function tokens(text,highlight=null,onWord=null,mobileMark=false){const box=el("div","en");const chars=Array.from(text);let a=0;function part(s,cls="",forced=null){if(!s)return;if(!forced){const phrase=course.words.filter(w=>w.type==="phrase").map(w=>({w,form:w.surface||w.lemma})).filter(x=>x.form&&x.form.includes(" ")).sort((a,b)=>b.form.length-a.form.length).find(x=>s.toLowerCase().includes(x.form.toLowerCase()));if(phrase){const at=s.toLowerCase().indexOf(phrase.form.toLowerCase());part(s.slice(0,at));part(s.slice(at,at+phrase.form.length),"",phrase.w);part(s.slice(at+phrase.form.length));return}}const matches=forced?[s]:s.split(/([A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*)/g);for(const t of matches){if(!t)continue;if(forced||/^[A-Za-z0-9]/.test(t)){const target=forced||(mobileMark?wordFor(t):null);const b=button(t,e=>onWord?onWord(target||t,e):lookup(forced||t),"tok "+cls+(mobileMark&&mobileMarkAllowed(target)?" study-mark":""));box.append(b)}else box.append(document.createTextNode(t));}}if(highlight){part(chars.slice(0,highlight.start_char).join(""));part(chars.slice(highlight.start_char,highlight.end_char).join(""),highlight.word.frequency,highlight.word);a=highlight.end_char;}part(chars.slice(a).join(""));return box}
function toggleSave(type,id){if(VSAuto.active())return notify("请先停止自动跟读");if(running)return notify("请先停止录音");let u=user();u[type]=u[type].includes(id)?u[type].filter(x=>x!==id):[...u[type],id];saveUser(u);render()}
async function lookup(value){if(VSAuto.active()||running)return notify("请先停止跟读");pauseMedia();let w=typeof value==="object"?value:wordFor(value),term=w?.lemma||String(value),token=++dictToken,root=$("dictBody");root.replaceChildren(el("h2","",term),row(button("美式发音",()=>speech(term)),button("英式发音",()=>speech(term,"en-GB"))));if(w){root.append(note([w.ipa_us,w.ipa_uk,w.pos,w.cefr].filter(Boolean).join(" · ")),el("p","",w.meaning_zh),note(w.meaning_en||""),button(user().words.includes(w.id)?"取消收藏":"收藏",()=>{let u=user();u.words=u.words.includes(w.id)?u.words.filter(x=>x!==w.id):[...u.words,w.id];saveUser(u);lookup(w)}));let c=idsRows(w.cue_ids);if(c.length)root.append(note(c.map(x=>x.en).join(" ")),note(c.map(x=>x.zh).join(" ")),button("播放视频原句",()=>{$("dictionary").close();let b=bounds(w.cue_ids);playRange(...b)}));}else root.append(note("通用词典查询中；中文释义若无可靠来源则不显示。"));if(!$("dictionary").open)$("dictionary").showModal();const entry=await VSDict.lookup(term);if(token!==dictToken)return;if(entry){if(entry.lemma!==term.toLowerCase())root.append(note("词形还原："+entry.lemma));if(entry.phonetic)root.append(note("/"+entry.phonetic+"/"));if(entry.zh&&!w)root.append(el("p","dict-definition",entry.zh));if(entry.en)root.append(el("p","dict-definition",entry.en));if(entry.pos)root.append(note("词性："+entry.pos));root.append(note([entry.bnc?"BNC "+entry.bnc:"",entry.frq?"当代词频 "+entry.frq:""].filter(Boolean).join(" · ")));root.append(note("词典：ECDICT · MIT"));}if(!w){let id=term.toLowerCase();let saved=!!user().lookups?.[id];root.append(button(saved?"取消收藏":"收藏查词",()=>{let u=user();u.lookups=u.lookups||{};if(u.lookups[id])delete u.lookups[id];else u.lookups[id]={word:term,meaning:entry?.zh||"",date:Date.now()};saveUser(u);lookup(term)}))}if(entry?.zh&&entry?.en)return;if(!/^[a-z][a-z'-]*$/i.test(term))return;try{const r=await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/"+encodeURIComponent(term.toLowerCase()),{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();const data=await r.json();if(token!==dictToken)return;for(const e of data.slice(0,1)){if(e.phonetic)root.append(note(e.phonetic));for(const m of (e.meanings||[]).slice(0,4))root.append(el("p","",`${m.partOfSpeech} · ${m.definitions?.[0]?.definition||""}`))}root.append(note("英文义项：Free Dictionary API；发音：系统语音合成。"))}catch{if(token===dictToken)root.append(note("在线词典暂不可用；未返回的释义不作猜测。"))}}
function showTab(t){if(viewingMode&&t!=="字幕")return;stopAuto();if(running){notify("请先完成或停止录音");return}if(t!==tab)mobileLoop=false;tab=t;pauseMedia();stopAt=null;loop=false;render()}

/* Fullscreen: fixed video rectangle, floating subtitles, then controls. Native captions are mirrored inside PlayerView because it overlays WebView. */
let studyFullscreen=false,landscapeDuration=0,landscapeLoopIndex=-1,landscapeLastIndex=-1,landscapeParent=null;
let landscapeControls=true,landscapeHideTimer=null,landscapeDirectControlsBefore=true,landscapeScrubbing=false;
let landscapePrefs={language:"both",font:2,position:16,alpha:.45,color:"white"};
try{const p=JSON.parse(localStorage.getItem("vs-landscape-prefs")||"null");if(p){if(["both","en","zh","none"].includes(p.language))landscapePrefs.language=p.language;if([0,1,2,3].includes(p.font))landscapePrefs.font=p.font;if([8,16,28,44].includes(p.position))landscapePrefs.position=p.position;if([0,.25,.45,.7].includes(p.alpha))landscapePrefs.alpha=p.alpha;if(["white","yellow"].includes(p.color))landscapePrefs.color=p.color}}catch{}
function saveLandscapePrefs(){try{localStorage.setItem("vs-landscape-prefs",JSON.stringify(landscapePrefs))}catch{}}
function landscapeModeLabel(){return {both:"EN/ZH",en:"EN",zh:"ZH",none:"—"}[landscapePrefs.language]}
function landscapeSeek(seconds){if(!Number.isFinite(seconds))return;seconds=clampEpisodeTime(seconds);if(bridgeMedia())biliCommand("seek",seconds);else try{video.currentTime=seconds}catch{}}
function landscapeCueIndex(t){return course?.subtitles.findIndex(c=>c.start_ms<=(t-subtitleOffset)*1000&&(t-subtitleOffset)*1000<c.end_ms)??-1}
function setLandscapeControls(visible){
 landscapeControls=visible;$("app").classList.toggle("study-landscape-controls-hidden",!visible);
 const rail=$("landscapeRail");rail.inert=!visible;$("landscapeActions").inert=!visible;
 $("landscapeDirectControls").inert=!visible;
}
function landscapeShowControls(){if(!studyFullscreen)return;setLandscapeControls(true);clearTimeout(landscapeHideTimer);if(nativeActive)nativeSend({action:"command",command:"showControls"});else if(mobilePlaying())landscapeHideTimer=setTimeout(()=>{if(studyFullscreen&&!landscapeScrubbing&&mobilePlaying())setLandscapeControls(false)},3000)}
function landscapeToggleDirectControls(){if(!studyFullscreen||nativeActive||mediaType!=="direct")return;if(landscapeControls){clearTimeout(landscapeHideTimer);setLandscapeControls(false)}else landscapeShowControls()}
function landscapeDirectPlayback(){if(studyFullscreen&&!nativeActive)landscapeShowControls()}
function landscapeUpdate(t){
 if(!studyFullscreen)return;const i=landscapeCueIndex(t);if(i>=0)landscapeLastIndex=i;
 const c=i>=0?course.subtitles[i]:null,rawZh=Array.isArray(course?.sourceTracks?.zh)?C.subtitleTextAt(course.sourceTracks.zh,(t-subtitleOffset)*1000):c?.zh||"";
 const mode=landscapePrefs.language,root=$("app");
 const direct=mediaType==="direct"&&!nativeActive;$("landscapeDirectControls").hidden=!direct;
 if(direct){const duration=Number.isFinite(video.duration)?video.duration:0,slider=$("landscapeProgress");slider.max=String(duration||1);if(!landscapeScrubbing)slider.value=String(Math.max(0,Math.min(duration,t)));slider.disabled=!duration;$("landscapeTime").textContent=time(t*1000)+" / "+time(duration*1000);const b=$("landscapeDirectPlay");const playing=mobilePlaying();if(b.dataset.playing!==String(playing)){b.dataset.playing=String(playing);b.replaceChildren(mobileIcon(playing?"pause":"play"));b.setAttribute("aria-label",playing?"暂停":"播放")}}
 root.dataset.landscapeLanguage=mode;root.dataset.landscapeFont=String(landscapePrefs.font);root.dataset.landscapeNative=String(nativeActive);const workspace=root.querySelector(".workspace");workspace.style.setProperty("--caption-bottom",landscapePrefs.position+"px");workspace.style.setProperty("--caption-alpha",String(landscapePrefs.alpha));workspace.style.setProperty("--caption-color",landscapePrefs.color==="yellow"?"#ffe36a":"#fff");const inset=direct&&video.videoWidth&&video.videoHeight?Math.max(0,(video.clientHeight-video.clientWidth*video.videoHeight/video.videoWidth)/2):0;workspace.style.setProperty("--video-inset",inset+"px");
 const en=$("landscapeEn"),zh=$("landscapeZh");if(en.textContent!==(c?.en||""))en.textContent=c?.en||"";if(zh.textContent!==rawZh)zh.textContent=rawZh;
 $("landscapeLanguage").textContent=landscapeModeLabel();
 $("landscapeRate").textContent=(bridgeMedia()?mediaRate:video.playbackRate)+"×";
 $("landscapeFont").setAttribute("aria-label","字幕字号："+["小","标准","大","特大"][landscapePrefs.font]);
 $("landscapeLoop").classList.toggle("on",landscapeLoopIndex>=0);$("landscapeLoop").setAttribute("aria-pressed",String(landscapeLoopIndex>=0));

}
function landscapeStep(delta){const n=course?.subtitles?.length||0;if(!n)return;const i=Math.max(0,Math.min(n-1,landscapeLastIndex+delta)),c=course.subtitles[i];landscapeLastIndex=i;if(landscapeLoopIndex>=0)landscapeLoopIndex=i;if(playCue(c)){stopAt=null;loop=false;landscapeUpdate(Math.max(0,c.start_ms/1000+subtitleOffset))}}
function landscapeToggleLoop(){if(landscapeLoopIndex>=0){landscapeLoopIndex=-1;landscapeUpdate(currentTime());return}const i=landscapeCueIndex(currentTime());if(i<0&&landscapeLastIndex<0)return notify("请先定位到一句字幕");landscapeLoopIndex=i>=0?i:landscapeLastIndex;const c=course.subtitles[landscapeLoopIndex];stopAt=null;loop=false;if(i<0)landscapeSeek(Math.max(0,c.start_ms/1000+subtitleOffset));landscapeUpdate(i<0?Math.max(0,c.start_ms/1000+subtitleOffset):currentTime())}
function landscapeCycleLanguage(){const modes=["both","en","zh","none"];landscapePrefs.language=modes[(modes.indexOf(landscapePrefs.language)+1)%modes.length];saveLandscapePrefs();landscapeUpdate(currentTime());requestAnimationFrame(nativeLayout)}
function landscapeCycleFont(){landscapePrefs.font=(landscapePrefs.font+1)%4;saveLandscapePrefs();landscapeUpdate(currentTime());requestAnimationFrame(nativeLayout)}
function landscapeCycleRate(){const rates=[.5,.75,1,1.25,1.5,1.75,2],now=bridgeMedia()?mediaRate:video.playbackRate;mobileRate(rates[(rates.indexOf(now)+1)%rates.length]);landscapeUpdate(currentTime())}
function landscapeSaveSentence(){const c=course?.subtitles[landscapeCueIndex(currentTime())];if(!c)return;const u=user();u.sentences=u.sentences.includes(c.id)?u.sentences.filter(id=>id!==c.id):[...u.sentences,c.id];saveUser(u);landscapeUpdate(currentTime())}
function landscapeSettingsSheet(){
 mobileSheet("播放器设置",body=>{
  const update=()=>{saveLandscapePrefs();landscapeUpdate(currentTime());requestAnimationFrame(nativeLayout);draw()};
  const go=fn=>{exitStudyFullscreen();$("studySheet").close();fn()};
  function draw(){
   body.replaceChildren();
   body.append(note("字幕设置"),mobileSheetRow("字幕语言",landscapeModeLabel(),()=>{landscapeCycleLanguage();draw()}),mobileSheetRow("字幕字号",["小","标准","大","特大"][landscapePrefs.font],()=>{landscapeCycleFont();draw()}),mobileSheetRow("字幕位置",["贴底","标准","较高","高"][[8,16,28,44].indexOf(landscapePrefs.position)],()=>{const v=[8,16,28,44];landscapePrefs.position=v[(v.indexOf(landscapePrefs.position)+1)%v.length];update()}),mobileSheetRow("字幕背景",Math.round(landscapePrefs.alpha*100)+"%",()=>{const v=[0,.25,.45,.7];landscapePrefs.alpha=v[(v.indexOf(landscapePrefs.alpha)+1)%v.length];update()}),mobileSheetRow("字幕颜色",landscapePrefs.color==="yellow"?"黄色":"白色",()=>{landscapePrefs.color=landscapePrefs.color==="white"?"yellow":"white";update()}),mobileSheetRow("字幕偏移",offsetLabel(),offsetSheet),mobileSheetRow("字幕检测记录",trackStatus(),()=>go(subtitleDiagnosticsSheet)),mobileSheetRow("导入外挂字幕","SRT / VTT / JSON",()=>go(()=>{$("sources").open=true;$("subtitleFile").click()})));
   if(movieContext?.lessonPack)body.append(mobileSheetRow("全部分集","任意选集",openMovieEpisodePicker));
   body.append(note("播放设置"),mobileSheetRow("播放语速",(bridgeMedia()?mediaRate:video.playbackRate)+"×",()=>{landscapeCycleRate();draw()}));
   if(nativeActive)body.append(mobileSheetRow("投屏到电视","",openStudyCast));
   if(nativeActive)body.append(mobileSheetRow("原生播放设置","可用音轨、画质等",()=>{$("studySheet").close();requestAnimationFrame(()=>{nativeLayout();nativeSend({action:"command",command:"nativeSettings"})})}));
   if(animationContext)body.append(mobileSheetRow("视频画质 / 线路","已有线路",()=>go(()=>{$("sources").open=true})));
   if(course?.subtitles?.length){
    body.append(note("字幕学习"),mobileSheetRow("上一句","",()=>{$("studySheet").close();landscapeStep(-1)}),mobileSheetRow("下一句","",()=>{$("studySheet").close();landscapeStep(1)}),mobileSheetRow("单句循环",landscapeLoopIndex>=0?"开启":"关闭",()=>{landscapeToggleLoop();draw()}),mobileSheetRow("收藏当前句子",user().sentences.includes(course.subtitles[landscapeCueIndex(currentTime())]?.id)?"已收藏":"",()=>{landscapeSaveSentence();draw()}));
   }
   if(viewingMode)body.append(mobileSheetRow("更多观看设置","",()=>go(viewingSettingsSheet)));if(!viewingMode)body.append(mobileSheetRow("单词标示","学习界面",()=>go(mobileMarksSheet)),mobileSheetRow("原文 / 翻译遮挡","学习界面",()=>go(mobileCaptionSheet)),mobileSheetRow("跟读","学习界面",()=>go(()=>mobileFollow(Math.max(0,landscapeLastIndex)))));
   body.append(mobileSheetRow("恢复全屏字幕默认设置","",()=>{landscapePrefs={language:"both",font:2,position:16,alpha:.45,color:"white"};update()}));
  }draw();
 })
}
function toggleStudyFullscreen(){if(studyFullscreen)exitStudyFullscreen();else enterStudyFullscreen()}
function enterStudyFullscreen(){
 if(studyFullscreen)return;if(running||VSAuto.active())return notify("请先结束跟读");if(!course)return notify("请先加载课程");
 if(bridgeMedia()&&!nativeActive)return notify("当前嵌入播放器不支持可靠的精读全屏联动，请使用APP原生播放");
 if(bridgeMedia()&&!nativeReady)return notify("播放器尚未就绪");if(mediaType==="direct"&&!video.currentSrc&&!video.getAttribute("src"))return notify("请先加载视频");
 studyFullscreen=true;landscapeLoopIndex=-1;landscapeLastIndex=landscapeCueIndex(currentTime());stopAt=null;loop=false;mobileLoop=false;
 $("sources").open=false;$("app").classList.add("study-landscape");landscapeDirectControlsBefore=video.controls;if(mediaType==="direct")video.controls=false;setLandscapeControls(true);$("landscapeRail").hidden=false;$("landscapeCaptions").hidden=false;$("landscapeActions").hidden=false;
 try{landscapeParent=parent!==window?parent.document.querySelector("#app.video-study-shell"):null;landscapeParent?.classList.add("vs-study-landscape-shell");parent.addEventListener("sf-android-back",exitStudyFullscreen);parent.addEventListener("hashchange",landscapeRouteChange);
 const bridge=parent.YQXYYAndroidApp;if(bridge?.requestVideoFullscreen)bridge.requestVideoFullscreen(true);else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});}catch{}
 landscapeUpdate(currentTime());landscapeShowControls();requestAnimationFrame(nativeLayout)
}
function landscapeRouteChange(){try{if(parent!==window&&!studyRoute())exitStudyFullscreen()}catch{exitStudyFullscreen()}}
function exitStudyFullscreen(){
 if(!studyFullscreen)return;studyFullscreen=false;landscapeLoopIndex=-1;stopAt=null;loop=false;clearTimeout(landscapeHideTimer);landscapeScrubbing=false;video.controls=landscapeDirectControlsBefore;setLandscapeControls(true);$("landscapeDirectControls").hidden=true;
 $("app").classList.remove("study-landscape");$("landscapeRail").hidden=true;$("landscapeCaptions").hidden=true;$("landscapeActions").hidden=true;landscapeParent?.classList.remove("vs-study-landscape-shell");landscapeParent=null;
 try{parent.removeEventListener("sf-android-back",exitStudyFullscreen);parent.removeEventListener("hashchange",landscapeRouteChange);const bridge=parent.YQXYYAndroidApp;if(bridge?.requestVideoFullscreen)bridge.requestVideoFullscreen(false);else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch{}
 render();requestAnimationFrame(nativeLayout)
}
function initStudyFullscreen(){
 $("studyFullscreenEnter").onclick=toggleStudyFullscreen;
 $("landscapeOffset").onclick=offsetSheet;$("landscapeRate").onclick=landscapeCycleRate;$("landscapeLanguage").onclick=landscapeCycleLanguage;$("landscapeFont").onclick=landscapeCycleFont;$("landscapeLoop").onclick=landscapeToggleLoop;$("landscapeExit").onclick=exitStudyFullscreen;
 $("landscapeSettings").onclick=landscapeSettingsSheet;
 for(const node of [$("landscapeRail"),$("landscapeActions")])node.addEventListener("click",e=>{if(e.target.closest("button"))landscapeShowControls()});
 video.addEventListener("click",landscapeToggleDirectControls);for(const event of ["play","pause","ended"])video.addEventListener(event,landscapeDirectPlayback);
 $("landscapeDirectPlay").onclick=()=>{if(video.paused)video.play().catch(()=>notify("播放失败"));else video.pause();landscapeShowControls()};
 const slider=$("landscapeProgress");slider.addEventListener("input",()=>{landscapeScrubbing=true;clearTimeout(landscapeHideTimer);$("landscapeTime").textContent=time(Number(slider.value)*1000)+" / "+time((Number(video.duration)||0)*1000)});slider.addEventListener("change",()=>{landscapeScrubbing=false;landscapeLoopIndex=-1;landscapeSeek(Number(slider.value));landscapeShowControls()});
 for(const [id,name] of [["landscapeLoop","loop"],["landscapeOffset","offset"],["landscapeSettings","settings"],["landscapeExit","fullscreen"],["studyFullscreenEnter","fullscreen"]])$(id).replaceChildren(mobileIcon(name));
 document.addEventListener("fullscreenchange",()=>{if(studyFullscreen&&!document.fullscreenElement&&!window.YQXYYAndroidApp&&!parent.YQXYYAndroidApp)exitStudyFullscreen()});
 window.addEventListener("pagehide",exitStudyFullscreen);
 window.addEventListener("keydown",e=>{if(studyFullscreen&&e.key==="Escape"){e.preventDefault();exitStudyFullscreen()}})
}

let formalLessonLoading=false,formalLessonError="";
const embeddedLesson=new URLSearchParams(location.search).get("embed")==="1"&&new URLSearchParams(location.search).has("lesson");
function renderFormalLoad(){const box=el("div","lesson-load-state");box.setAttribute("role","status");if(formalLessonError){box.append(el("div","", "课程暂时无法打开"),button("重新加载",()=>load($("courseUrl").value),"primary"))}else{box.setAttribute("aria-label","正在加载课程");const skeleton=el("div","lesson-skeleton");for(let i=0;i<3;i++)skeleton.append(el("div","lesson-skeleton-line"));box.append(skeleton)}content.append(box)}
function render(){updateMovieEpisodeBar();const keep=phoneStudy()&&mobileRenderedCourse===course?.course?.id&&mobileRenderedTab===tab,scroll=keep?content.scrollTop:0;mobileRenderedCourse=course?.course?.id;mobileRenderedTab=tab;document.querySelectorAll("#tabs button").forEach(b=>b.classList.toggle("on",b.textContent===tab));toolbar.replaceChildren();content.replaceChildren();animationWordViews.clear();animationWordIndex=-1;content.classList.toggle("study-mobile-subs",phoneStudy()&&tab==="字幕");content.classList.toggle("study-mobile-usage",phoneStudy()&&tab==="用法");content.classList.toggle("study-mobile-words",phoneStudy()&&tab==="单词");content.classList.toggle("study-mobile-shadow",phoneStudy()&&tab==="跟读");content.classList.toggle("study-mobile-quiz",phoneStudy()&&tab==="测验");mobileRenderControls();if(!course){if(embeddedLesson){renderFormalLoad();return}content.append(el("div","empty","请在课程设置中导入第一集 C0013397.course.aligned.json，或载入已发布的 V1.0 R2 课程。"),button("导入课程",()=>{$("sources").open=true;$("courseFile").click()},"primary"));return}if(tab==="字幕")renderSubs();else if(tab==="用法")renderUsage();else if(tab==="单词")renderWords();else if(tab==="跟读")renderShadow();else if(tab==="测验")renderQuizHome();else content.append(el("div","empty","对话板块预留，尚未定义课程规则。"));if(tab==="字幕"){if(movieContext?.lessonPack){const next=nextStudyEpisode();if(next)content.append(row(button("下一集",e=>goStudyEpisode(next,e.currentTarget),"primary")))}syncSourceChinese(currentTime());if(animationContext)paintAnimationList(currentTime());}if(keep)content.scrollTop=scroll;else if(phoneStudy()&&tab==="字幕"&&active>0)scrollStudyCard(content.querySelector(".sub.active"),"center")}

/* Phone learning controls; use the existing player/bridge and follow-up module. */
const phoneStudy=()=>matchMedia("(max-width:740px)").matches;
const mobilePrefsKey="vs-mobile-study-prefs";
let mobilePrefs={en:"show",zh:"show",font:"normal",marks:true,follow:true,markLevel:"all",markType:"all"};
try{const saved=JSON.parse(localStorage.getItem(mobilePrefsKey)||"null");if(saved&&typeof saved==="object"){mobilePrefs={en:C.captionMode(saved.en),zh:C.captionMode(saved.zh),font:["small","normal","large","xlarge"].includes(saved.font)?saved.font:"normal",marks:saved.marks!==false,follow:saved.follow!==false,markLevel:["all","A1","A2","B1","B2","C1","C2"].includes(saved.markLevel)?saved.markLevel:"all",markType:["all","word","phrase"].includes(saved.markType)?saved.markType:"all"}}}catch{}
let mobileToolsOpen=false,mobileLoop=false,mobileSelected=0,mobileRenderedCourse=null,mobileRenderedTab="",mobileUsageOpen=new Set(),mobileUsageFilter=false;
const iconPaths={
 captions:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M6 10h4m3 0h5M6 14h7m3 0h2"/>',
 offset:'<rect x="3" y="2" width="18" height="12" rx="2"/><path d="M6 6h4m3 0h5M6 10h12M3 19h18m-15-3-3 3 3 3m12-6 3 3-3 3"/>',
 prev:'<path d="M6 5v14m12-14L8 12l10 7z" fill="currentColor"/>',
 next:'<path d="M18 5v14M6 5l10 7-10 7z" fill="currentColor"/>',
 play:'<path d="M8 5l12 7-12 7z" fill="currentColor" stroke="none"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="5"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m10 2-.8 3-2 .9-2.7-1.5-2 3.5L5 10v4l-2.5 2.1 2 3.5L7.2 18l2 .9.8 3.1h4l.8-3 2-.9 2.7 1.5 2-3.5L19 14v-4l2.5-2.1-2-3.5L16.8 6l-2-.9L14 2z"/>',
 loop:'<path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14-1v3a2 2 0 0 1-2 2H3"/>',
 follow:'<rect x="4" y="3" width="12" height="18" rx="2"/><path d="M7 7h6M7 11h6M7 15h6m6-8v10m-2-2 2 2 2-2"/>',
 shadow:'<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/>',
 marks:'<path d="m4 17 3-6L17 1l6 6-10 10-6 3zM4 22h16M7 11l6 6"/>',
 heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',
 volume:'<path d="M3 9v6h4l5 4V5L7 9H3zm13 0a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',
 chevron:'<path d="m6 9 6 6 6-6"/>',
 sort:'<path d="M7 3v14m-4-10 4-4 4 4M17 21V7m-4 10 4 4 4-4"/>',
 replay:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
 fullscreen:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>'
};
function mobileIcon(name){const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.8");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.setAttribute("aria-hidden","true");svg.innerHTML=iconPaths[name]||"";return svg}
function mobileIconButton(name,label,fn,cls=""){const b=button("",fn,"study-icon-btn "+cls);b.setAttribute("aria-label",label);b.title=label;b.append(mobileIcon(name));return b}
function mobilePlaying(){return bridgeMedia()?mediaPlaying:!video.paused&&!video.ended}
function mobileRefreshControls(){if(studyFullscreen)landscapeUpdate(currentTime());const b=document.getElementById("studyPlay");if(!b)return;const playing=mobilePlaying();if(b.dataset.playing!==String(playing)){b.dataset.playing=String(playing);b.setAttribute("aria-label",playing?"暂停":"播放");b.title=playing?"暂停":"播放";b.replaceChildren(mobileIcon(playing?"pause":"play"))}}
function mobileSavePrefs(){try{localStorage.setItem(mobilePrefsKey,JSON.stringify(mobilePrefs))}catch{}}
// Scroll only the study pane. scrollIntoView also scrolls the containing
// document/iframe and can pull the video completely above the viewport.
function scrollStudyCard(node,block="nearest",behavior="auto"){
 if(!node||!content.contains(node)||content.clientHeight<=0)return;
 const bounds=content.getBoundingClientRect(),rect=node.getBoundingClientRect(),top=bounds.top+content.clientTop,bottom=top+content.clientHeight;
 let delta=0;
 if(block==="center")delta=(rect.top+rect.bottom)/2-(top+bottom)/2;
 else if(rect.top<top)delta=rect.top-top;else if(rect.bottom>bottom)delta=Math.min(rect.bottom-bottom,rect.top-top);
 if(Math.abs(delta)>1){const target=Math.max(0,Math.min(content.scrollHeight-content.clientHeight,content.scrollTop+delta));content.scrollTo({top:target,behavior});}
}
function mobileSelect(index,scroll=true){if(!course?.subtitles?.length)return;mobileSelected=Math.max(0,Math.min(course.subtitles.length-1,index));active=mobileSelected;content.querySelector(".sub.active")?.classList.remove("active");const card=content.querySelector('[data-index="'+active+'"]');if(card){card.classList.add("active");if(scroll)scrollStudyCard(card,"center","smooth")}syncSourceChinese(course.subtitles[active].start_ms/1000+subtitleOffset,active)}
function mobilePlaySentence(index){if(running||VSAuto.active())return notify("请先结束跟读");const c=course?.subtitles?.[index];if(!c)return;if(thirdParty()&&!embedFullControl()){mobileSelect(index);if(!embedState.clock)mediaTime=c.start_ms/1000;notify("字幕位置 "+time(c.start_ms)+"；请在播放器内定位");return}if(playCue(c)){mobileSelect(index);if(mobileLoop){shadowIndex=index;loop=true}mobileRefreshControls()}}
function mobileStep(delta){const n=course?.subtitles?.length||0;if(n)mobilePlaySentence(Math.max(0,Math.min(n-1,mobileSelected+delta)))}
function mobileTogglePlay(){if(thirdParty()){if(!(embedState.play&&embedState.pause))return notify("请使用画面内播放控件");if(running||VSAuto.active())return notify("请先结束跟读");if(!course)return;const segment=episodeBounds();if(segment&&!mobilePlaying()&&embedFullControl()&&(currentTime()<segment[0]/1000||currentTime()>=segment[1]/1000-.1)){playVideoRange(segment[0],segment[1]);return}stopAt=null;loop=false;const command=mobilePlaying()?"pause":"play";if(!embedController?.command(command))return notify("播放器未接受请求，请点击画面内控件");return;}if(running||VSAuto.active())return notify("请先结束跟读");if(!course)return;if(mobilePlaying()){pauseMedia();mobileRefreshControls();return}if(mobileLoop){mobilePlaySentence(mobileSelected);return}const segment=episodeBounds();if(segment&&(currentTime()<segment[0]/1000||currentTime()>=segment[1]/1000-.1)){playVideoRange(segment[0],segment[1]);mobileRefreshControls();return}stopAt=null;loop=false;if(bridgeMedia()){if(nativeActive&&!nativeReady)return notify("播放器尚未就绪");biliCommand("play")}else if(video.currentSrc||video.getAttribute("src"))video.play().catch(()=>notify("播放失败，请点击播放器重试"));else notify("请先加载可播放视频");mobileRefreshControls()}
function mobileToggleLoop(){if(thirdParty()&&!embedFullControl())return notify("当前播放器未开放单句循环控制");if(running||VSAuto.active())return notify("请先结束跟读");mobileLoop=!mobileLoop;if(mobileLoop&&course?.subtitles?.[mobileSelected]){const c=course.subtitles[mobileSelected];if(mobilePlaying()){const [start,end]=shiftedRange(c.start_ms,c.end_ms);if(currentTime()*1000>=start&&currentTime()*1000<end){shadowIndex=mobileSelected;stopAt=end/1000;loop=true}else mobilePlaySentence(mobileSelected)}}else{loop=false;stopAt=null}mobileRenderControls()}
function mobileFollow(index=mobileSelected){if(running||VSAuto.active())return notify("请先结束跟读");shadowScope="all";shadowIndex=index;showTab("跟读")}
function mobileRate(value){if(thirdParty()){if(!embedController?.command("setRate",value))notify("请使用第三方播放器的倍速设置");return}if(bridgeMedia()){mediaRate=value;biliCommand("setRate",value)}else video.playbackRate=value}
function mobileSheet(title,draw){if(running||VSAuto.active())return notify("请先结束跟读");pauseMedia();const d=$("studySheet"),body=$("studySheetBody");d.classList.remove("word-filter-dialog");$("studySheetTitle").textContent=title;body.replaceChildren();draw(body);if(!d.open)d.showModal();mobileRefreshControls()}
function mobileSheetRow(label,value,fn){const b=button("",fn,"study-sheet-row");b.append(el("span","",label),el("span","study-sheet-value",value));return b}
function offsetKey(){return C.subtitleOffsetKey(course,movieContext)}
 function loadSubtitleOffset(){try{const key=offsetKey(),saved=localStorage.getItem(key);if(saved!==null)return C.normalizeSubtitleOffset(saved);return C.normalizeSubtitleOffset(localStorage.getItem("vs-subtitle-offset:"+String(course?.course?.id||"")))}catch{return 0}}
function offsetLabel(){return (subtitleOffset>0?"+":"")+subtitleOffset.toFixed(1)+" 秒";}
function changeSubtitleOffset(value){
 subtitleOffset=C.normalizeSubtitleOffset(value);try{localStorage.setItem(offsetKey(),String(subtitleOffset))}catch{}
 stopAt=null;loop=false;landscapeLoopIndex=-1;active=-1;syncSubtitleTime(currentTime());if(studyFullscreen)landscapeUpdate(currentTime());
}
function offsetControls(body,redraw){
 const limit=C.SUBTITLE_OFFSET_LIMIT,input=el("input"),slider=el("input");
 input.type="number";input.min=String(-limit);input.max=String(limit);input.step="0.1";input.value=String(subtitleOffset);input.setAttribute("aria-label","字幕偏移秒数");input.inputMode="decimal";input.style.minWidth="0";input.style.width="100%";
 slider.type="range";slider.min=input.min;slider.max=input.max;slider.step=input.step;slider.value=input.value;slider.setAttribute("aria-label","字幕偏移粗调");slider.style.width="100%";
 const apply=()=>{if(input.value.trim()===""||!Number.isFinite(Number(input.value))){notify("请输入有效的偏移秒数");return}changeSubtitleOffset(Number(input.value));redraw()};
 slider.oninput=()=>{input.value=slider.value};slider.onchange=apply;input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();apply()}};
 body.append(el("div","note","当前字幕偏移 "+offsetLabel()),slider,note("−300 秒　　0　　+300 秒"),row(input,button("应用",apply,"primary")));
 for(const step of [10,1,.1])body.append(row(button("−"+step+" 秒",()=>{changeSubtitleOffset(subtitleOffset-step);redraw()}),button("+"+step+" 秒",()=>{changeSubtitleOffset(subtitleOffset+step);redraw()})));
 body.append(button("恢复默认",()=>{changeSubtitleOffset(0);redraw()}),note("正值延后字幕，负值提前；同一影片同一线路的分集共享偏移，其他课程独立保存。"));
}
function offsetSheet(){mobileSheet("字幕偏移",body=>{function draw(){body.replaceChildren();offsetControls(body,draw)}draw()})}
function subtitleDiagnosticsSheet(){mobileSheet("字幕检测记录",body=>{body.append(note(trackStatus()));if(thirdParty())body.append(note(embedStatusText()),note("有效消息："+(embedState.received||0)+" · 最近："+(embedState.lastEvent||"未收到")+" · 跳转："+(embedState.seek?"可请求":"未确认")),button("重新查询播放器状态",()=>{embedController?.probe();notify("已请求状态，请查看进度回传")}),button("手动字幕对时",embedTimeSheet),button("播放源",embedSourceSheet));if(movieContext?.movieResourceId){body.append(note("电影资源ID："+movieContext.movieResourceId),note(movieSubtitleMessage||"尚未读取整片字幕"),button("重新读取已有整片字幕",()=>{$("studySheet").close();void loadPublishedMovieSubtitles(course)}));}for(const x of nativeTextTracks)body.append(note("ExoPlayer: "+[x.language,x.name,x.mime].filter(Boolean).join(" · ")));for(const x of subtitleDiagnostics)body.append(note([x.language,x.name,x.status,x.count].filter(Boolean).join(" · ")));if(!nativeTextTracks.length&&!subtitleDiagnostics.length)body.append(note("尚未取得轨道检测结果"));body.append(note("M3U8 媒体分片本身可能没有独立字幕；内嵌 CC 也不一定能导出完整时间轴。"),button("重新检测字幕",()=>{$("studySheet").close();if(thirdParty()){embedController?.probe();notify(embedStatusText());return}requestNativeTracks()}),button("导入字幕文件",()=>{$("studySheet").close();$("sources").open=true;$("subtitleFile").click()}));if(movieContext)body.append(button("查找外挂中英文字幕",movieSubtitleLookupSheet));})}
function movieSubtitleLookupSheet(){
 if(!movieContext)return;
 mobileSheet("查找外挂中英文字幕",body=>{
  const meta=movieContext.subtitleLookup||{},title=el("input"),year=el("input"),results=el("div"),status=note("选择与当前片源匹配的字幕版本。已有字幕默认保留。");
  title.value=meta.query||"";title.placeholder="英文片名或 IMDb 编号";title.setAttribute("aria-label","片名 / IMDb 编号");
  year.type="number";year.min="1900";year.max="2100";year.value=meta.year||"";year.placeholder="年份（选填）";year.setAttribute("aria-label","年份");
  const tv=meta.mediaType==="tv",season=Number(meta.season),episode=Number(meta.episode);
  if(tv&&(!Number.isSafeInteger(season)||season<1||!Number.isSafeInteger(episode)||episode<1)){body.append(note("缺少可靠季集信息，请手动导入字幕。"));return}
  const target=course,source=course.media?.video_url,context=movieContext;
  const current=()=>course===target&&course.media?.video_url===source&&movieContext===context&&results.isConnected&&$("studySheet").open;
  const native=/YQXYYAndroid\//i.test(navigator.userAgent||"")&&window.VSSubtitleLookup;
  const nativeApi=native?window.VSSubtitleLookup.createPublicSubtitles(async r=>{if(!r.ok)throw Error("字幕服务 HTTP "+r.status);return r.text()},(url,options)=>fetch("/.netlify/functions/native-subtitle-fetch?url="+encodeURIComponent(url),{signal:options.signal,cache:"no-store"}),{clean:v=>String(v||"").replace(/<[^>]*>/g,"").trim(),normalize:v=>String(v||"").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu,""),toVtt:v=>v}):null;
  const api=async payload=>{
   if(nativeApi)return nativeApi(payload);
   const response=await fetch("/.netlify/functions/source-explorer-api",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
   const data=await response.json();if(!response.ok||data.error)throw Error(data.error||"字幕服务暂不可用");return data;
  };
  let request=0,busy=false;
  const present=lang=>target.sourceTracks?.[lang]?.length||target.subtitles?.filter(c=>c[lang]).length||0;
  const searchButton=button("同时查找中英文字幕",()=>search());
  async function search(imdbId){
   if(busy)return;
   const serial=++request;results.replaceChildren();status.textContent="正在查找中英文字幕版本…";searchButton.disabled=true;
   try{
    const query=title.value.trim()||imdbId;if(!query)throw Error("请输入片名");
    const data=await api({action:"subtitles",query,year:year.value||undefined,imdbId,language:"both",mediaType:tv?"tv":"movie",season,episode});
    if(serial!==request||!current())return;
    status.textContent=data.message||"请选择同一影片版本的中英文字幕。";
    for(const film of data.films||[])results.append(button(film.name+" · "+film.year,()=>search(film.id)));
    if(data.films?.length)return;
    const picks={},choices={};
    for(const [lang,label] of [["en","英文字幕"],["zh","中文字幕"]]){
     const files=(data.list||[]).filter(f=>(f.language||"en")===lang);
     choices[lang]=files;const select=el("select"),wrap=el("label");select.setAttribute("aria-label",label);
     const keep=el("option","",present(lang)?"保留现有 "+present(lang)+" 句":"暂不加载");keep.value="";select.append(keep);
     files.forEach((file,i)=>{const opt=el("option","",file.label||label+" "+(i+1));opt.value=String(i);select.append(opt)});
     if(!present(lang)&&files.length)select.value="0";
     select.style.width="100%";wrap.append(el("strong","",label+" · "+files.length+" 个版本"),select);results.append(wrap);
     picks[lang]=select;
    }
    if(!choices.en.length&&!choices.zh.length)return;
    const load=button("加载所选中英文字幕",async()=>{
     if(busy||!current())return;
     const selected=["en","zh"].filter(lang=>picks[lang].value!=="").map(lang=>[lang,choices[lang][Number(picks[lang].value)]]);
     if(!selected.length){status.textContent="未选择新的字幕；已保留现有字幕。";return}
     if(!confirm("确认所选字幕与当前视频版本匹配，并且你有权使用这些字幕？"))return;
     busy=true;load.disabled=true;searchButton.disabled=true;const serial=++request;status.textContent="正在并行读取所选字幕…";
     try{
      const outcomes=await Promise.allSettled(selected.map(async ([lang,file])=>{
       const result=await api({action:"subtitle-download",fileId:file.id,provider:file.provider,imdbId:file.imdbId||data.film?.id,language:lang,mediaType:tv?"tv":"movie",season,episode});
       if(result.language&&result.language!==lang)throw Error("返回字幕语言不匹配");
       const rows=M.normalizeRuntimeTrack(M.parseText(result.text));if(!rows.length)throw Error("所选字幕无有效正文");
       if(Number.isFinite(landscapeDuration)&&landscapeDuration>0&&rows.at(-1).end_ms>landscapeDuration*1000+15000)throw Error("字幕超出当前视频时长，请选其他版本");
       return rows;
      }));
      if(serial!==request||!current())return;
      const tracks={},messages=[];
      outcomes.forEach((result,i)=>{const lang=selected[i][0],label=lang==="en"?"英文":"中文";if(result.status==="fulfilled"){tracks[lang]=result.value;messages.push(label+" "+result.value.length+" 句")}else messages.push(label+"失败："+result.reason.message)});
      if(Object.keys(tracks).length){
       if(viewingMode){
        const existing=target.sourceTracks||{},fallback=lang=>(target.subtitles||[]).filter(c=>c[lang]).map(c=>({start_ms:c.start_ms,end_ms:c.end_ms,text:c[lang]}));
        target.sourceTracks={en:existing.en?.length?existing.en:fallback("en"),zh:existing.zh?.length?existing.zh:fallback("zh"),...tracks};
        target.subtitles=M.runtimeSubtitles(target.sourceTracks.en,target.sourceTracks.zh,C.subtitlePreviews);
        for(const lang of Object.keys(tracks))runtimeTrackState[lang]="loaded";
        refreshSubtitlePreviews();active=-1;mobileSelected=0;refreshAnimationWords();refreshRuntimeStatus();syncSubtitleTime(currentTime());
       }else for(const lang of ["en","zh"])if(tracks[lang])applyImportedCues(tracks[lang],lang);
      }
      status.textContent=messages.join(" · ")+"。未选或失败的字幕保持原样。";
      if(outcomes.every(r=>r.status==="fulfilled")){$("studySheet").close();notify(messages.join(" · ")+"；请核对同步")}
     }catch(e){if(current())status.textContent=e.message}
     finally{busy=false;load.disabled=false;searchButton.disabled=false}
    },"primary");results.append(load);
   }catch(e){if(serial===request&&current())status.textContent=e.message}
   finally{if(serial===request)searchButton.disabled=false}
  }
  body.append(title,year);if(tv)body.append(note("第"+season+"季 · 第"+episode+"集"));body.append(searchButton,status,results);
 })
}
function mobileCaptionSheet(){mobileSheet("字幕设置",body=>{
 const labels={show:"显示",mask:"遮挡",hide:"隐藏"};let openKey=null;
 function draw(){body.replaceChildren();for(const [k,label] of [["en","原文字幕"],["zh","翻译字幕"]]){
 const wrap=el("div","caption-setting-wrap"),row=mobileSheetRow(label,labels[mobilePrefs[k]],()=>{openKey=openKey===k?null:k;draw()});row.setAttribute("aria-expanded",String(openKey===k));wrap.append(row);
 if(openKey===k){const menu=el("div","caption-mode-menu");menu.setAttribute("role","group");menu.setAttribute("aria-label",label+"模式");for(const value of ["show","mask","hide"]){const selected=mobilePrefs[k]===value,b=button("",()=>{mobilePrefs[k]=value;mobileSavePrefs();openKey=null;render();draw()},"caption-mode-option");b.setAttribute("aria-pressed",String(selected));b.append(el("span","",labels[value]));if(selected)b.append(el("span","caption-mode-check","✓"));menu.append(b)}wrap.append(menu)}body.append(wrap)
 }offsetControls(body,draw);body.append(mobileSheetRow("字幕检测记录",trackStatus(),subtitleDiagnosticsSheet));}draw()
})}
function mobileRateSheet(){mobileSheet("播放语速",body=>{const now=bridgeMedia()?mediaRate:video.playbackRate;for(const v of [.5,.75,1,1.25,1.5,1.75,2])body.append(mobileSheetRow(v.toFixed(v===1||v===2?1:2).replace(/0$/,"").replace(/\.$/,"") + "×",v===now?"已选":"",()=>{mobileRate(v);$("studySheet").close();mobileRenderControls()}))})}
function mobileFontSheet(){mobileSheet("字号大小",body=>{for(const [k,label] of [["small","小"],["normal","标准"],["large","大"],["xlarge","特大"]])body.append(mobileSheetRow(label,k===mobilePrefs.font?"已选":"",()=>{mobilePrefs.font=k;mobileSavePrefs();$("studySheet").close();render()}))})}
function mobileToggleFollow(){mobilePrefs.follow=!mobilePrefs.follow;mobileSavePrefs();if(mobilePrefs.follow&&tab==="字幕")scrollStudyCard(content.querySelector(".sub.active"),"center","smooth");mobileRenderControls()}
function mobileMarkAllowed(word){return !!word&&mobilePrefs.marks&&(mobilePrefs.markLevel==="all"||word.cefr===mobilePrefs.markLevel)&&(mobilePrefs.markType==="all"||word.type===mobilePrefs.markType)}
function mobileMarksSheet(){mobileSheet("单词标示",body=>{function draw(){body.replaceChildren();body.append(mobileSheetRow("单词标示",mobilePrefs.marks?"开启":"关闭",()=>{mobilePrefs.marks=!mobilePrefs.marks;mobileSavePrefs();render();draw()}));const level=select([["all","全部难度"],...["A1","A2","B1","B2","C1","C2"].map(x=>[x,x])],mobilePrefs.markLevel,v=>{mobilePrefs.markLevel=v;mobileSavePrefs();render()});const type=select([["all","全部类型"],["word","单词"],["phrase","短语"]],mobilePrefs.markType,v=>{mobilePrefs.markType=v;mobileSavePrefs();render()});for(const [label,input] of [["词汇难度",level],["词汇类型",type]]){const r=el("label","study-sheet-row");r.append(el("span","",label),input);body.append(r)}}draw()})}
function mobileTool(name,label,fn,value="",on=false){const b=button("",fn,"study-tool"+(on?" on":""));if(name)b.append(mobileIcon(name));else b.append(el("span","study-tool-glyph",value));b.append(el("span","",label));if(on)b.setAttribute("aria-pressed","true");return b}
function refreshAnimationWords(){
 if(!animationContext)return;
 const sync=parent.SFWordSync,revision=++animationWordRevision,cues=(course?.sourceTracks?.en||[]).map(c=>({startMs:c.start_ms,endMs:c.end_ms,text:c.text}));
 animationWordRows=sync?.prepare(cues,null)||[];animationWordViews.clear();animationWordIndex=-1;
 if(sync&&cues.length&&animationContext.wordData)Promise.resolve(sync.load(animationContext.wordData,cues)).then(rows=>{if(revision===animationWordRevision){animationWordRows=rows;render()}}).catch(()=>{});
}
function animationListEnglish(c,i){
 const sync=parent.SFWordSync,prepared=animationWordRows[i];
 if(!sync||!prepared)return tokens(c.en,null,(value,e)=>{e.stopPropagation();if(mobilePlaying()||active!==i)mobilePlaySentence(i);else lookup(value)},true);
 const root=el("div","en"),view=sync.render(prepared,false);
 root.append(view.fragment);animationWordViews.set(i,view);
 for(const span of view.nodes){span.tabIndex=0;span.setAttribute("role","button");const tap=e=>{e.stopPropagation();if(mobilePlaying()||active!==i)mobilePlaySentence(i);else{const term=span.textContent.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9’']+$/g,"");if(term)lookup(term)}};span.onclick=tap;span.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();tap(e)}}}
 return root;
}
function paintAnimationList(t){
 if(!animationContext||!course||!animationWordViews.size)return;
 const sync=parent.SFWordSync;if(!sync)return;
 const ms=(t-subtitleOffset)*1000,i=(course.sourceTracks?.en||[]).findIndex(c=>c.start_ms<=ms&&ms<c.end_ms);
 if(animationWordIndex!==i){sync.paint(animationWordViews.get(animationWordIndex),-1,false);animationWordIndex=i}
 if(i>=0)sync.paint(animationWordViews.get(i),ms,mobilePrefs.marks);
}
function viewingSettingsSheet(){
 mobileSheet("播放器设置",body=>{
  const open=fn=>{$("studySheet").close();fn()};
  function draw(){
   body.replaceChildren();
   body.append(mobileSheetRow("字幕设置","语言 / 遮挡",mobileCaptionSheet),mobileSheetRow("字幕偏移",offsetLabel(),offsetSheet),mobileSheetRow("字幕字号","",mobileFontSheet),mobileSheetRow("播放倍速",(bridgeMedia()?mediaRate:video.playbackRate)+"×",mobileRateSheet),mobileSheetRow("单句循环",mobileLoop?"开启":"关闭",()=>{mobileToggleLoop();draw()}),mobileSheetRow("字幕自动滚动",mobilePrefs.follow?"开启":"关闭",()=>{mobileToggleFollow();draw()}));
   if(nativeActive)body.append(mobileSheetRow("投屏到电视","",openStudyCast));
   if(movieContext?.sources?.length)body.append(mobileSheetRow("播放源",movieContext.sources.find(x=>x.selected)?.label||"",embedSourceSheet));
   if(thirdParty())body.append(mobileSheetRow("手动字幕对时",time(mediaTime*1000),embedTimeSheet));
   if(animationContext)body.append(mobileSheetRow("逐词高亮",mobilePrefs.marks?"开启":"关闭",()=>{mobilePrefs.marks=!mobilePrefs.marks;mobileSavePrefs();render();draw()}));
   body.append(mobileSheetRow("字幕检测记录",trackStatus(),subtitleDiagnosticsSheet),mobileSheetRow("导入外挂字幕","SRT / VTT / JSON",()=>open(()=>{$("sources").open=true;$("subtitleFile").click()})));if(movieContext&&!movieContext.lessonPack)body.append(mobileSheetRow("查找外挂中英文字幕","手动核对版本",movieSubtitleLookupSheet));
   if(animationContext){
    body.append(note("动画故事"),mobileSheetRow("完成观看","",()=>{animationContext.complete();notify("已记录观看完成")}),mobileSheetRow("画质 / 线路","",()=>open(()=>{$("sources").open=true})));
    for(const [key,label] of animationContext.modules||[])body.append(mobileSheetRow(label,"原有课程",()=>open(()=>{nativeClose();animationContext.openModule(key)})));
   }
  }draw()
 })
}
function mobileRenderControls(){const root=$("studyBottom");root.replaceChildren();root.classList.remove("shadow-bottom");root.hidden=!phoneStudy()||tab!=="字幕"||!course;if(root.hidden)return;if(mobileToolsOpen){const tools=el("div","study-tools");const rate=bridgeMedia()?mediaRate:video.playbackRate;tools.append(mobileTool("loop","单句循环",mobileToggleLoop,"",mobileLoop),mobileTool("follow","字幕跟读",mobileToggleFollow,"",mobilePrefs.follow),mobileTool(null,"播放语速",mobileRateSheet,rate+"×"),mobileTool(null,"字号大小",mobileFontSheet,"Aa"),mobileTool("marks","单词标示",mobileMarksSheet,"",mobilePrefs.marks));if(nativeActive)tools.append(mobileTool(null,"投屏",openStudyCast,"TV"));root.append(tools)}const bar=el("div","study-controls");const play=mobileIconButton("play","播放",mobileTogglePlay,"study-main-play");play.id="studyPlay";const settings=mobileIconButton("settings","更多设置",()=>{if(viewingMode||movieContext?.sources?.length)return viewingSettingsSheet();mobileToolsOpen=!mobileToolsOpen;mobileRenderControls()},mobileToolsOpen?"on":"");settings.setAttribute("aria-expanded",String(mobileToolsOpen));bar.append(mobileIconButton("captions","字幕设置",mobileCaptionSheet),mobileIconButton("prev","上一句",()=>mobileStep(-1)),play,mobileIconButton("next","下一句",()=>mobileStep(1)),settings);root.append(bar);mobileRefreshControls();if(thirdParty())refreshEmbedStatus()}
function mobileGrammarSaved(){return local.get(key()+":grammarSaved",[])}
function mobileGrammarToggle(g,b){const before=mobileGrammarSaved(),saved=before.includes(g.point_id);local.set(key()+":grammarSaved",saved?before.filter(x=>x!==g.point_id):[...before,g.point_id]);b.textContent=saved?"收藏用法":"已收藏用法";if(tab==="用法"&&mobileUsageFilter)render()}
function mobileGrammarDetail(g){const details=el("details","study-grammar");details.open=mobileUsageOpen.has(g.point_id);const summary=el("summary","","✧ "+(C.grammarReference(g)?grammarTitle(g):"语法说明"));details.append(summary);const body=el("div","study-grammar-body");const save=button(mobileGrammarSaved().includes(g.point_id)?"已收藏用法":"收藏用法",()=>mobileGrammarToggle(g,save),"study-grammar-save");body.append(grammarExplanation(g),save);details.append(body);details.addEventListener("click",e=>e.stopPropagation());details.addEventListener("toggle",()=>{if(details.open)mobileUsageOpen.add(g.point_id);else mobileUsageOpen.delete(g.point_id)});return details}
function mobileRenderSubs(){if(!course.subtitles.length){content.append(el("div","empty",trackStatus()));if(movieContext?.movieResourceId){content.append(note(movieSubtitleMessage||"正在匹配原始整片字幕"),button("重新读取已有字幕",()=>void loadPublishedMovieSubtitles(course)));}if(movieContext)content.append(button("查找外挂中英文字幕",movieSubtitleLookupSheet,"primary"));content.append(button("字幕检测记录",subtitleDiagnosticsSheet),button("导入字幕",()=>{$("sources").open=true;$("subtitleFile").click()}));return}content.dataset.studyFont=mobilePrefs.font;content.classList.toggle("study-no-marks",!mobilePrefs.marks);if(mobilePrefs.en==="hide"&&mobilePrefs.zh==="hide"){content.append(el("div","empty","字幕已隐藏，可在底部字幕设置中恢复。"));return}if(active<0&&course.subtitles.length)active=mobileSelected;for(const [i,c] of course.subtitles.entries()){const card=el("article","card sub study-cue"+(active===i?" active":""));card.dataset.index=i;card.onclick=()=>mobilePlaySentence(i);const text=el("div","study-cue-text");if(mobilePrefs.en==="mask")text.append(maskedEnglish(c,i));else if(mobilePrefs.en==="show")text.append(animationContext&&mobilePrefs.marks&&animationWordRows[i]?.cue?.text===c.en?animationListEnglish(c,i):tokens(c.en,C.getHighlight(c,course.words),(value,e)=>{e.stopPropagation();if(mobilePlaying()||active!==i)mobilePlaySentence(i);else lookup(value)},true));if(mobilePrefs.zh!=="hide")text.append(subtitleChinese(c,i));for(const g of course.grammar.filter(g=>g.cue_ids.at(-1)===c.id))text.append(mobileGrammarDetail(g));const actions=el("div","study-cue-actions");const saved=user().sentences.includes(c.id),heart=mobileIconButton("heart",saved?"取消收藏句子":"收藏句子",e=>{e.stopPropagation();toggleSave("sentences",c.id)},"study-heart"+(saved?" saved":""));heart.setAttribute("aria-pressed",String(saved));const mic=mobileIconButton("shadow","跟读本句",e=>{e.stopPropagation();mobileFollow(i)});actions.append(heart);if(!viewingMode)actions.append(mic);card.append(text,actions);content.append(card)}}

function renderSubs(){if(phoneStudy())return mobileRenderSubs();
 if(thirdParty()){toolbar.append(desktopEmbedControls());if(!movieContext?.lessonPack)toolbar.append(button("查找外挂中英文字幕",movieSubtitleLookupSheet),button("重新读取已有字幕",()=>void loadPublishedMovieSubtitles(course)));refreshDesktopEmbedControls();}
 else if(movieContext?.sources?.length)toolbar.append(button("播放器设置",viewingSettingsSheet));
 toolbar.append(button("字幕偏移",offsetSheet),button("字幕检测记录",subtitleDiagnosticsSheet),select([["both","双语"],["en","英文"],["zh","中文"]],caption,v=>{caption=v;render()}),button("上一句",()=>{if(thirdParty())return mobileStep(-1);let c=course.subtitles[Math.max(0,active-1)];if(c)playCue(c)}),button("下一句",()=>{if(thirdParty())return mobileStep(1);let c=course.subtitles[Math.min(course.subtitles.length-1,active+1)];if(c)playCue(c)}),note(course.subtitles.length+" 条字幕"));course.subtitles.forEach((c,i)=>{let d=el("article","card sub"+(active===i?" active":""));d.dataset.index=i;d.append(row(button(time(c.start_ms),()=>thirdParty()?mobilePlaySentence(i):playCue(c),"time"),button(user().sentences.includes(c.id)?"已精选":"精选",()=>toggleSave("sentences",c.id))));if(caption!=="zh")d.append(tokens(c.en,C.getHighlight(c,course.words)));if(caption!=="en")d.append(subtitleChinese(c,i));for(const g of course.grammar.filter(g=>g.cue_ids.at(-1)===c.id)){let n=el("div","note");n.append(el("div","point",g.point_id+" "+g.point_name),note(g.explanation_zh,""));d.append(n)}content.append(d)})}

/* Usage cards are derived exclusively from reviewed course cues, words and grammar. */
function mobileUsageCards(){
 return course.grammar.map(g=>({id:g.point_id,cues:idsRows(g.cue_ids),grammar:[g]})).filter(item=>item.cues.length).sort((a,b)=>a.cues[0].start_ms-b.cues[0].start_ms)
}
function grammarTitle(g){const ref=C.grammarReference(g);return ref?ref.id+" · "+ref.name:g.point_name}
function grammarExplanation(g){
 const section=el("section","usage-section"),ref=C.grammarReference(g);
 section.append(el("span","usage-label","语法说明"),el("div","grammar-reference",grammarTitle(g)));
 if(!ref)section.append(el("div","grammar-unlinked","语法知识点待核对"));
 const paragraph=el("div","usage-explanation");
 if(g.explanation_zh)paragraph.append(el("p","",g.explanation_zh));
 if(g.pattern)paragraph.append(el("p","usage-pattern",g.pattern));
 section.append(paragraph);return section
}
function mobileUsageHeart(label,saved,fn){
 const b=mobileIconButton("heart",label,fn,"study-heart"+(saved?" saved":""));b.setAttribute("aria-pressed",String(saved));return b
}
function mobileUsageText(item){
 const box=el("div","usage-original"),text=item.cues.map(c=>c.en).join(" "),g=item.grammar[0];
 const forms=(Array.isArray(g.focus_texts)?g.focus_texts:typeof g.focus_text==="string"?[g.focus_text]:[]).filter(x=>typeof x==="string"&&x.trim()).sort((a,b)=>b.length-a.length);
 const lower=text.toLowerCase();let cursor=0;
 while(cursor<text.length){let best=null;for(const form of forms){const at=lower.indexOf(form.toLowerCase(),cursor);if(at>=0&&(!best||at<best.at||(at===best.at&&form.length>best.length)))best={at,length:form.length}}
 if(!best){box.append(document.createTextNode(text.slice(cursor)));break}box.append(document.createTextNode(text.slice(cursor,best.at)),el("span","usage-mark",text.slice(best.at,best.at+best.length)));cursor=best.at+best.length}
 return box
}
function mobileUsageFavorite(item){const before=mobileGrammarSaved(),id=item.grammar[0].point_id;local.set(key()+":grammarSaved",before.includes(id)?before.filter(x=>x!==id):[...before,id]);render()}
function mobileUsageIsSaved(item){return mobileGrammarSaved().includes(item.grammar[0].point_id)}
function mobileUsageSection(title){const root=el("section","usage-section");root.append(el("span","usage-label",title));return root}
function mobileUsageFeedback(item){const feedback=local.get(key()+":usageFeedback",{}),current=feedback[item.id]||"";const root=el("div","usage-feedback");root.append(el("p","","你认为这笔笔记如何？"));const bar=el("div","usage-feedback-actions");for(const [value,label] of [["dislike","不喜欢"],["like","喜欢"]]){const b=button(label,()=>{const next={...local.get(key()+":usageFeedback",{})};if(next[item.id]===value)delete next[item.id];else next[item.id]=value;local.set(key()+":usageFeedback",next);render()},current===value?"on":"");b.setAttribute("aria-pressed",String(current===value));bar.append(b)}root.append(bar);return root}
function mobileRenderUsage(){
 const items=mobileUsageCards();
 toolbar.append(button(mobileUsageFilter?"显示全部":"已收藏用法",()=>{mobileUsageFilter=!mobileUsageFilter;render()},mobileUsageFilter?"on":""));
 const visible=items.filter(item=>!mobileUsageFilter||mobileUsageIsSaved(item));if(!visible.length){content.append(el("div","empty",mobileUsageFilter?"暂无收藏用法":"本课暂无精选用法"));return}
 for(const item of visible){
  const first=item.cues[0],last=item.cues.at(-1),expandedKey="usage:"+item.id;
  const card=el("article","card usage-card");
  const top=el("div","usage-top");top.append(el("span","usage-spark","✦"),button(time(first.start_ms),()=>playRange(first.start_ms,last.end_ms),"usage-time"),mobileIconButton("volume","播放原句",()=>playRange(first.start_ms,last.end_ms),"usage-audio"));card.append(top);
  const orig=el("div","usage-original-row");orig.append(mobileUsageText(item),mobileUsageHeart(mobileUsageIsSaved(item)?"取消收藏用法":"收藏用法",mobileUsageIsSaved(item),()=>mobileUsageFavorite(item)));card.append(orig);
  const details=el("details","usage-expand");details.open=mobileUsageOpen.has(expandedKey);
  const summary=el("summary","usage-chevron");summary.setAttribute("aria-label","展开或收起用法说明");summary.append(mobileIcon("chevron"));details.append(summary);
  const body=el("div","usage-expanded-body");
  for(const g of item.grammar)body.append(grammarExplanation(g));details.append(body);
  details.addEventListener("toggle",()=>{if(details.open)mobileUsageOpen.add(expandedKey);else mobileUsageOpen.delete(expandedKey)});
  card.append(details);content.append(card)
 }
}

function renderUsage(){if(phoneStudy())return mobileRenderUsage();toolbar.append(note(course.grammar.length+" 个精选语法"));if(phoneStudy())toolbar.append(button(mobileUsageFilter?"显示全部":"已收藏用法",()=>{mobileUsageFilter=!mobileUsageFilter;render()},mobileUsageFilter?"on":""));for(const g of [...course.grammar].filter(g=>!phoneStudy()||!mobileUsageFilter||mobileGrammarSaved().includes(g.point_id)).sort((a,b)=>(bounds(a.cue_ids)?.[0]||0)-(bounds(b.cue_ids)?.[0]||0))){let cs=idsRows(g.cue_ids),b=bounds(g.cue_ids),d=el("article","card sub");if(b)d.append(button(time(b[0])+" – "+time(b[1]),()=>playRange(...b),"time"));d.append(el("div","point",grammarTitle(g)));for(const c of cs)d.append(el("div","en",c.en));d.append(grammarExplanation(g));if(phoneStudy()){const b=button(mobileGrammarSaved().includes(g.point_id)?"已收藏用法":"收藏用法",()=>mobileGrammarToggle(g,b));d.append(b)}content.append(d)}}

const defaultWordFilter=()=>({saved:true,phrases:true,featured:true,levels:[],exam:[]});
let mobileWordFilter=defaultWordFilter(),mobileWordSort="az";
function wordFilterDialog(){
 const draft={...mobileWordFilter,levels:[...mobileWordFilter.levels],exam:[...mobileWordFilter.exam]};
 mobileSheet("单词筛选",body=>{const dlg=$("studySheet");dlg.classList.add("word-filter-dialog");
 function draw(){body.replaceChildren();const reset=button("重置",()=>{Object.assign(draft,defaultWordFilter());draw()},"word-reset");body.append(reset);
 for(const [k,label] of [["saved","收藏单词"],["phrases","短语"],["featured","重点单词"]]){const l=el("label","word-check"),x=el("input");x.type="checkbox";x.checked=draft[k];x.onchange=()=>draft[k]=x.checked;l.append(x,document.createTextNode(label));body.append(l)}
 function chips(title,k,options){const section=el("div","word-filter-section");section.append(el("strong","",title));const r=el("div","word-chips");for(const [v,label] of [["","不限"],...options]){const on=v?draft[k].includes(v):!draft[k].length;const b=button(label,()=>{draft[k]=v?(draft[k].includes(v)?draft[k].filter(x=>x!==v):[...draft[k],v]):[];draw()},on?"on":"");b.setAttribute("aria-pressed",String(on));r.append(b)}section.append(r);body.append(section)}
 chips("难易度","levels",["A1","A2","B1","B2","C1","C2"].map(v=>[v,v]));
 chips("考试项目","exam",[["toeic","多益"],["gept-elementary","英检初级"],["gept-intermediate","英检中级"],["gept-advanced","英检高级"]]);
 body.append(note("考试筛选仅使用课程已标注的考试词汇。"),button("确定",()=>{mobileWordFilter={...draft};dlg.close();render()},"primary word-confirm"))
 }draw()})
}
function renderMobileWords(){const filter=button("单词筛选",wordFilterDialog,"word-filter-button");const sortWrap=el("div","word-sort-wrap"),sort=mobileIconButton("sort","排序",()=>{if(sortWrap.querySelector(".word-sort-menu")){sortWrap.querySelector(".word-sort-menu").remove();sort.setAttribute("aria-expanded","false");return}const menu=el("div","word-sort-menu");for(const [v,label] of [["az","字母 A - Z"],["za","字母 Z - A"],["easy","简单 - 困难"],["hard","困难 - 简单"]]){const b=button(label+(v===mobileWordSort?"　✓":""),()=>{mobileWordSort=v;render()});menu.append(b)}sortWrap.append(menu);sort.setAttribute("aria-expanded","true")});sort.setAttribute("aria-expanded","false");sortWrap.append(sort);toolbar.append(filter,sortWrap);
 const u=user(),items=C.filterStudyWords(course.words,u.words,mobileWordFilter,mobileWordSort);
 for(const w of items){const d=el("article","card word-list-card"),main=el("div","word-list-main");main.append(el("strong","word-title",w.lemma),el("div","word-list-meaning",[w.pos,w.meaning_zh].filter(Boolean).join(" ")));main.onclick=()=>lookup(w);main.tabIndex=0;main.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();lookup(w)}};d.append(main,mobileUsageHeart(u.words.includes(w.id)?"取消收藏":"收藏",u.words.includes(w.id),()=>toggleSave("words",w.id)));content.append(d)}
 if(!items.length)content.append(el("div","empty","没有符合条件的单词或短语"))
}

function renderWords(){if(phoneStudy())return renderMobileWords();toolbar.append(select([["all","全部词汇"],["high","高频"],["medium","中频"],["low","低频"],["unknown","词频待核"],["phrase","短语"],["saved","已收藏"],["known","已掌握"],["A1","A1"],["A2","A2"],["B1","B1"],["B2","B2"],["C1","C1"],["C2","C2"]],wordFilter,v=>{wordFilter=v;render()}),select([["time","出现顺序"],["alpha","字母顺序"],["rank","词频"]],wordSort,v=>{wordSort=v;render()}));let u=user(),a=course.words.filter(w=>wordFilter==="all"||wordFilter===w.frequency||wordFilter===w.type||wordFilter===w.cefr||(wordFilter==="saved"&&u.words.includes(w.id))||(wordFilter==="known"&&u.known.includes(w.id)));a.sort((a,b)=>wordSort==="alpha"?a.lemma.localeCompare(b.lemma):wordSort==="rank"?(a.frequency_rank||Infinity)-(b.frequency_rank||Infinity):(bounds(a.cue_ids)?.[0]||0)-(bounds(b.cue_ids)?.[0]||0));for(const w of a){let d=el("article","card");d.append(row(button(w.lemma,()=>lookup(w),"tok word-title "+w.frequency),button(u.words.includes(w.id)?"已收藏":"收藏",()=>toggleSave("words",w.id))),el("div","zh",`${w.pos||""} ${w.meaning_zh}`),row(note({high:"高频",medium:"中频",low:"低频",unknown:"待核"}[w.frequency]||"待核"),note(w.cefr||"CEFR待核"),button("发音",()=>speech(w.lemma)),button(u.known.includes(w.id)?"已掌握":"标记掌握",()=>toggleSave("known",w.id))));let b=bounds(w.cue_ids);if(b)d.append(button("原句 "+time(b[0]),()=>playRange(...b),"time"));content.append(d)}if(!a.length)content.append(el("div","empty","无匹配词汇"))}
function shadowRows(){const featured=new Set([...course.grammar.flatMap(g=>g.cue_ids||[]),...course.words.map(w=>w.primary_cue_id).filter(Boolean)]);return course.subtitles.map((c,i)=>({c,i})).filter(x=>shadowScope==="all"||(shadowScope==="featured"?featured.has(x.c.id):user().sentences.includes(x.c.id)))}
function waitFor(check,alive,timeout,label){return new Promise((resolve,reject)=>{const start=Date.now();const t=setInterval(()=>{if(!alive()){clearInterval(t);reject(Error("已停止"));return}if(check()){clearInterval(t);resolve();return}if(Date.now()-start>timeout){clearInterval(t);reject(Error(label))}},80)})}
function stopAuto(){if(VSAuto.active())VSAuto.stop()}
function autoShadow(list,status,audio,btn){if(VSAuto.active()){VSAuto.stop();status.textContent="已停止自动跟读";return}const config=VSAuto.config;VSAuto.start(list,list.findIndex(x=>x.i===shadowIndex),{select:({c,i})=>{shadowIndex=i;content.querySelectorAll("[data-shadow-index]").forEach(n=>n.classList.toggle("active",Number(n.dataset.shadowIndex)===i));scrollStudyCard(content.querySelector('[data-shadow-index="'+i+'"]'));status.textContent="准备："+time(c.start_ms);audio.pause();audio.hidden=true},status:t=>status.textContent=t,play:async({c},alive)=>{if(!playCue(c))throw Error("请先加载可播放视频");await waitFor(()=>!mediaPlaying&&currentTime()>=shiftedRange(c.start_ms,c.end_ms)[1]/1000-.35,alive,Math.max(20000,(c.end_ms-c.start_ms)/Math.max(.25,bridgeMedia()?mediaRate:video.playbackRate)+15000),"原声播放超时，请检查视频源")},capture:async({c},alive,score)=>new Promise(async(resolve,reject)=>{let timeout;try{await capture(c.en,res=>{clearTimeout(timeout);resolve({...res,hasAudio:!!recordUrl})},{score,automatic:true});const handle=record;timeout=setTimeout(()=>{if(alive()&&record===handle&&running)handle?.stop()},Math.max(3500,Math.min(30000,(c.end_ms-c.start_ms)*1.5+2500)))}catch(e){clearTimeout(timeout);reject(e)}}),result:({c},res)=>{status.replaceChildren(note(res.score==null?(res.reason||"本次录音完成"):"跟读匹配度 "+res.score+"% · "+res.text));if(res.score!=null){let u=user();u.speech[c.id]={score:res.score,date:Date.now()};saveUser(u)}if(recordUrl){audio.src=recordUrl;if(!phoneStudy())audio.hidden=false;const replay=document.querySelector(".shadow-replay");if(replay)replay.disabled=false}},replay:async alive=>{try{await audio.play();await waitFor(()=>audio.ended,alive,35000,"回听已暂停")}catch(e){if(alive())status.append(note("可手动回听录音"))}},stop:()=>{pauseMedia();stopAt=null;audio.pause();record?.stop();btn.textContent="开始自动跟读"},finished:()=>{btn.textContent="开始自动跟读"}});btn.textContent="停止自动跟读"}

function shadowSettings(){mobileSheet("跟读设置",body=>{const config=VSAuto.config;body.append(mobileSheetRow("播放语速",""+(bridgeMedia()?mediaRate:video.playbackRate)+"×",()=>mobileRateSheet()));for(const [k,label,values] of [["repeat","原声播放次数",[1,2,3,4,5]],["delay","跟读等待时间（秒）",[1,2,3]]]){const r=el("label","study-sheet-row");r.append(el("span","",label),select(values.map(v=>[String(v),String(v)]),String(config[k]),v=>config[k]=Number(v)));body.append(r)}for(const [k,label] of [["score","文字匹配度评分"],["replay","自动回听"],["advance","自动下一句"]]){const r=el("label","study-sheet-row"),x=el("input");x.type="checkbox";x.checked=config[k];x.onchange=()=>config[k]=x.checked;r.append(el("span","",label),x);body.append(r)}})}
function renderMobileShadow(){
 const list=shadowRows();if(!list.some(x=>x.i===shadowIndex))shadowIndex=list[0]?.i??0;
 const bottom=$("studyBottom");bottom.hidden=false;bottom.classList.add("shadow-bottom");
 const panel=el("div","shadow-panel"),top=el("div","shadow-top"),modes=el("div","shadow-modes");
 for(const [v,label] of [[true,"自动"],[false,"手动"]])modes.append(button(label,()=>{if(running||VSAuto.active())return notify("请先停止跟读");shadowAuto=v;render()},shadowAuto===v?"on":""));
 const scope=select([["all","所有句子"],["featured","精选句子"],["saved","收藏句子"]],shadowScope,v=>{if(running||VSAuto.active()){render();return}shadowScope=v;render()});top.append(modes,scope,mobileIconButton("settings","跟读设置",shadowSettings));panel.append(top);
 if(!list.length){content.append(el("div","empty","暂无符合条件的跟读句子"));bottom.append(panel);return}
 const current=course.subtitles[shadowIndex],status=el("div","shadow-status"),audio=el("audio");audio.hidden=true;if(recordUrl)audio.src=recordUrl;
 const controls=el("div","shadow-control-grid");let rec,replay;
 const play=mobileIconButton("play","播放原声",()=>{if(running||VSAuto.active())return notify("请先停止跟读");playCue(current)},"shadow-play");
 replay=mobileIconButton("replay","回听录音",()=>{if(running||VSAuto.active()||!recordUrl)return;if(!audio.paused){audio.pause();return}audio.src=recordUrl;audio.play().catch(()=>notify("录音回听失败"))},"shadow-replay");replay.disabled=!recordUrl;
 if(shadowAuto){rec=button("开始自动跟读",()=>autoShadow(list,status,audio,rec),"shadow-record")}else{rec=mobileIconButton("shadow","开始录音",async()=>{if(running){record?.stop();return}rec.classList.add("recording");rec.setAttribute("aria-label","停止录音");status.textContent="正在录音…";try{await capture(current.en,res=>{rec.classList.remove("recording");rec.setAttribute("aria-label","开始录音");status.textContent=res.score==null?(res.reason||"录音完成"):"文字匹配度 "+res.score+"% · "+res.text;if(res.score!=null){const u=user();u.speech[current.id]={score:res.score,date:Date.now()};saveUser(u)}if(recordUrl){audio.src=recordUrl;replay.disabled=false}})}catch(e){rec.classList.remove("recording");rec.setAttribute("aria-label","开始录音");status.textContent=e.message}},"shadow-record")}
 controls.append(play,rec,replay);panel.append(controls,status,audio);bottom.append(panel);
 for(const {c,i} of list){const card=el("article","card sub shadow-cue"+(i===shadowIndex?" active":""));card.dataset.shadowIndex=i;card.append(el("div","en",c.en),el("div","zh",previewChinese(c,i)));card.onclick=()=>{if(running||VSAuto.active())return notify("请先停止跟读");if(recordUrl){URL.revokeObjectURL(recordUrl);recordUrl=""}shadowIndex=i;render();playCue(c)};content.append(card)}
}
function renderShadow(){if(phoneStudy())return renderMobileShadow();let list=shadowRows();if(!list.some(x=>x.i===shadowIndex))shadowIndex=list[0]?.i??0;toolbar.append(select([["all","所有句子"],["featured","精选句子"],["saved","收藏句子"]],shadowScope,v=>{if(running||VSAuto.active())return;shadowScope=v;render()}),select([["manual","手动"],["auto","自动引导"]],shadowAuto?"auto":"manual",v=>{if(running||VSAuto.active())return;shadowAuto=v==="auto";render()}),select([["0.75","0.75×"],["1","1×"],["1.25","1.25×"]],String(bridgeMedia()?mediaRate:video.playbackRate),v=>{if(bridgeMedia()){mediaRate=Number(v);biliCommand("setRate",mediaRate)}else video.playbackRate=Number(v)}));if(!list.length){content.append(el("div","empty","请先选择需要跟读的句子"));return}const c=course.subtitles[shadowIndex],d=el("div","shadowTools"),status=note("先听原声，再录音。评分仅为文字匹配度。"),audio=el("audio");audio.controls=true;audio.hidden=!recordUrl;if(recordUrl)audio.src=recordUrl;let rec=button("开始录音",async()=>{if(VSAuto.active())return notify("请先停止自动跟读");if(running){record?.stop();return}rec.textContent="停止录音";try{await capture(c.en,result=>{rec.textContent="开始录音";status.replaceChildren(note(result.text||"未获得识别文本"));if(result.score!=null){status.append(el("div","score",result.score+"%"));let en=el("div","en");C.score(c.en,result.text).target.forEach((w,i)=>en.append(el("span",C.score(c.en,result.text).matched.includes(i)?"good":"wrong",w+" ")));status.append(en);let u=user();u.speech[c.id]={score:result.score,date:Date.now()};saveUser(u)}else status.append(note(result.reason||"语音识别不可用，可回听录音"));if(recordUrl){audio.src=recordUrl;audio.hidden=false}if(shadowAuto)status.append(button("下一句",()=>nextShadow(list)))});}catch(e){rec.textContent="开始录音";status.textContent=e.message}},"primary");if(shadowAuto){const opts=el("div","row"),config=VSAuto.config;opts.append(select([["1","原声1遍"],["2","原声2遍"],["3","原声3遍"],["4","原声4遍"],["5","原声5遍"]],String(config.repeat),v=>config.repeat=Number(v)),select([["1","等待1秒"],["2","等待2秒"],["3","等待3秒"]],String(config.delay),v=>config.delay=Number(v)));for(const [k,label] of [["score","自动评分"],["replay","自动回听"],["advance","自动下一句"]]){let l=el("label","small"),input=el("input");input.type="checkbox";input.checked=config[k];input.onchange=()=>config[k]=input.checked;l.append(input,document.createTextNode(label));opts.append(l)}const autoBtn=button("开始自动跟读",()=>autoShadow(list,status,audio,autoBtn),"primary");d.append(opts,autoBtn)}d.append(row(button("原声",()=>playCue(c)),button("循环",()=>{playCue(c);loop=true}),rec,button("下一句",()=>nextShadow(list))),status,audio);content.append(d);for(const {c,i} of list){let card=el("article","card sub"+(i===shadowIndex?" active":""));card.dataset.shadowIndex=i;card.append(row(button(time(c.start_ms),()=>{if(running||VSAuto.active())return notify("请先停止自动跟读");if(recordUrl){URL.revokeObjectURL(recordUrl);recordUrl=""}shadowIndex=i;render();playCue(c)},"time"),button(user().sentences.includes(c.id)?"已精选":"精选",()=>toggleSave("sentences",c.id))),tokens(c.en,C.getHighlight(c,course.words)),el("div","zh",c.zh));content.append(card)}}
function nextShadow(list){stopAuto();if(running)return notify("请先停止录音");if(recordUrl){URL.revokeObjectURL(recordUrl);recordUrl=""}let i=list.findIndex(x=>x.i===shadowIndex);shadowIndex=list[Math.min(list.length-1,i+1)].i;render();if(shadowAuto)playCue(course.subtitles[shadowIndex])}
async function capture(target,cb,options={}){if(running)return;pauseMedia();stopAt=null;const native=options.score===false?null:window.Capacitor?.Plugins?.SpeechRecognition;const R=options.score===false?null:(window.SpeechRecognition||window.webkitSpeechRecognition);let rec=null,stream=null,recognizer=null,chunks=[],spoken="",why="",finished=false,stopping=false,asrDone=false,audioDone=false,finishTimer=null;running=true;
function finish(){if(finished||!stopping||!asrDone||!audioDone)return;finished=true;running=false;clearTimeout(finishTimer);record=null;stream?.getTracks().forEach(t=>t.stop());let v=spoken.trim();cb({text:v,score:v?C.score(target,v).score:null,reason:why||(!v?"未识别到语音，请重试":null)})}
function stop(){if(stopping)return;stopping=true;try{recognizer?.stop()}catch{asrDone=true}if(native)Promise.resolve(native.stop()).catch(()=>{});try{if(rec?.state==="recording")rec.stop();else audioDone=true}catch{audioDone=true}finishTimer=setTimeout(()=>{asrDone=true;audioDone=true;finish()},2200);finish()}
record={stop};
try{if(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder){stream=await navigator.mediaDevices.getUserMedia({audio:true});rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=()=>{if(recordUrl)URL.revokeObjectURL(recordUrl);recordUrl=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType||"audio/webm"}));audioDone=true;finish()};rec.start()}else{audioDone=true;why="录音功能不可用"}if(native){try{const p=await native.checkPermissions?.();if(p?.speechRecognition!=="granted")await native.requestPermissions?.();Promise.resolve(native.start({language:"en-US",maxResults:1,partialResults:false,popup:false})).then(x=>{spoken=x?.matches?.[0]||"";asrDone=true;stop();finish()}).catch(()=>{why="原生语音识别不可用";asrDone=true;finish()})}catch{why="原生语音识别未授权";asrDone=true}}else if(R){recognizer=new R();recognizer.lang="en-US";recognizer.continuous=false;recognizer.interimResults=false;recognizer.onresult=e=>{spoken=Array.from(e.results).map(x=>x[0].transcript).join(" ")};recognizer.onerror=e=>{why="语音识别失败："+e.error};recognizer.onend=()=>{asrDone=true;stop();finish()};try{recognizer.start()}catch{why="无法启动浏览器语音识别";asrDone=true}}else{asrDone=true;why=options.score===false?"本次不评分":"当前设备无可用语音识别接口"}if(!rec&&!recognizer&&!native){stopping=true;finish()}}catch(e){running=false;record=null;stream?.getTracks().forEach(t=>t.stop());throw Error("麦克风不可用，请检查权限")}}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

let matchSession=null,savedReview=null;
function quizMenuCard(label,icon,fn){const b=button("",fn,"quiz-menu-card");b.append(mobileIcon(icon),el("strong","",label),mobileIcon("chevron"));return b}
function renderMobileQuizHome(){const n=course.quiz.length;content.append(quizMenuCard("课程综合测验（"+n+"题）","follow",()=>openQuiz(false)),quizMenuCard("单词配对练习","captions",()=>openWordMatch(false)),quizMenuCard("复习收藏的单词单句","marks",openSavedReview));if(n<10)content.append(note("本课现有 "+n+" 道正式测验题，尚未补齐10道。"))}
function openWordMatch(savedOnly){const u=user(),pool=course.words.filter(w=>!savedOnly||u.words.includes(w.id)),pairs=C.matchingWords(shuffle(pool));if(!pairs.length)return notify("暂无可配对的词汇");pauseMedia();savedReview=null;matchSession={pairs,round:0,done:[],left:null,right:null,mistakes:0,savedOnly};const dlg=$("quiz");dlg.classList.add("word-match-quiz");if(!dlg.open)dlg.showModal();drawWordMatch()}
function drawWordMatch(){const m=matchSession;if(!m)return;const root=$("quizBody"),foot=$("quizFooter");root.replaceChildren();foot.replaceChildren();$("quizProgress").max=m.pairs.length;$("quizProgress").value=m.done.length;$("quizCount").textContent=m.done.length+"/"+m.pairs.length+"组";
 if(m.done.length===m.pairs.length){root.append(el("h2","","单词配对完成"),el("div","score",m.done.length+"/"+m.pairs.length),note("错误配对 "+m.mistakes+" 次"));local.set(key()+":wordMatchSummary",{total:m.pairs.length,mistakes:m.mistakes,date:Date.now()});foot.append(button("完成",()=>{$("quiz").close();render()},"primary"));return}
 const round=m.pairs.slice(m.round*5,m.round*5+5);if(!m.rightOrder||m.rightRound!==m.round){m.rightOrder=shuffle(round);m.rightRound=m.round}
 root.append(el("div","match-title","单词配对"));const grid=el("div","word-match-grid"),l=el("div","word-match-column"),r=el("div","word-match-column");
 function pick(side,id){if(m.done.includes(id))return;m[side]=id;if(m.left&&m.right){if(m.left===m.right){m.done.push(id);if(round.every(p=>m.done.includes(p.id)))m.round++}else{m.mistakes++;notify("配对不正确，请重试")}m.left=m.right=null}drawWordMatch()}
 for(const [side,column,items] of [["left",l,round],["right",r,m.rightOrder]])for(const p of items){const b=button(side==="left"?p.zh:p.en,()=>pick(side,p.id),"word-match-tile"+(m.done.includes(p.id)?" passed":m[side]===p.id?" on":""));b.disabled=m.done.includes(p.id);column.append(b)}grid.append(l,r);root.append(grid)
}
function openSavedReview(){const u=user();pauseMedia();matchSession=null;const dlg=$("quiz");dlg.classList.add("word-match-quiz");if(!dlg.open)dlg.showModal();const root=$("quizBody"),foot=$("quizFooter");root.replaceChildren();foot.replaceChildren();const words=course.words.filter(w=>u.words.includes(w.id)),sentences=course.subtitles.map((c,i)=>({c,i})).filter(({c})=>u.sentences.includes(c.id));$("quizProgress").max=Math.max(1,words.length+sentences.length);$("quizProgress").value=0;$("quizCount").textContent=words.length+sentences.length+" 项";root.append(el("h2","","收藏复习"));if(words.length)root.append(button("收藏单词配对（"+words.length+"）",()=>openWordMatch(true),"primary"));for(const {c,i} of sentences){const card=el("div","card");card.append(el("div","en",c.en));const d=el("details");d.append(el("summary","","显示译文"),el("div","zh",previewChinese(c,i)));card.append(d,button("练习原句",()=>{dlg.close();showTab("跟读");shadowIndex=i;render()}));root.append(card)}if(!words.length&&!sentences.length)root.append(note("暂无收藏的单词或句子"));foot.append(button("返回",()=>{dlg.close();render()}))}
function renderQuizHome(){if(phoneStudy())return renderMobileQuizHome();let s=local.get(key()+":quiz",null);content.append(el("div","card",`${course.quiz.length} 项练习 · 错题循环直至全部答对`),button(s?.queue?.length?"继续练习":"开始测验",()=>openQuiz(false),"primary"),button("重新开始",()=>openQuiz(true)),note("记录首次正确率、最终完成率和错题。"))}
function openQuiz(reset){matchSession=null;savedReview=null;$("quiz").classList.remove("word-match-quiz");pauseMedia();if(!course.quiz.length)return notify("本课暂无测验");session=reset?null:local.get(key()+":quiz",null);if(!session||!Array.isArray(session.queue)||[...session.queue,...session.passed].some(id=>!course.quiz.some(q=>q.id===id))||new Set([...session.queue,...session.passed]).size!==course.quiz.length)session=C.quizStart(course.quiz);local.set(key()+":quiz",session);if(!$("quiz").open)$("quiz").showModal();newQuestion()}
function newQuestion(){quizChoice=null;pairLeft=null;pairRight=null;pairDone=[];pairMistake=false;quizFeedback=false;quizVersion=null;quizOptions=[];drawQuiz()}
function qCurrent(){return course.quiz.find(q=>q.id===session.queue[0])}
function setQuizProgress(){const s=C.stats(session,course.quiz.length);$("quizProgress").max=s.total||1;$("quizProgress").value=s.passed;$("quizCount").textContent=`${s.passed}/${s.total}`}
function answer(ok,detail){if(quizFeedback)return;const q=qCurrent();session=C.submit(session,q.id,ok,detail);local.set(key()+":quiz",session);if(!ok){let u=user();for(const w of q.word_ids||[])if(!u.words.includes(w))u.words.push(w);if(!u.review.some(r=>r.id===q.id))u.review.push({id:q.id,type:q.type,words:q.word_ids||[],grammar:q.grammar_point_ids||[]});saveUser(u)}quizFeedback=true;setQuizProgress();const b=$("quizBody");b.append(el("p",ok?"good":"wrong",ok?"答对了":"答错了，稍后重练"),note(quizVersion?.explanation_zh||q.explanation_zh||""));$("quizFooter").replaceChildren(button(session.queue.length?"下一题":"查看总结",newQuestion,"primary"));}
function drawQuiz(){setQuizProgress();const root=$("quizBody"),foot=$("quizFooter");root.replaceChildren();foot.replaceChildren();if(!session.queue.length)return summary();const base=qCurrent(),q=quizVersion||base;root.append(note(session.attempts[base.id]?"错题重练":"课程练习"),el("h2","",q.prompt));
if(q.type==="matching"){if(!quizOptions.length)quizOptions=shuffle(q.pairs);const grid=el("div","pairgrid"),l=el("div"),r=el("div");function pick(side,id){if(quizFeedback||pairDone.includes(id))return;if(side==="l")pairLeft=id;else pairRight=id;if(pairLeft&&pairRight){if(pairLeft===pairRight)pairDone.push(id);else{pairMistake=true;notify("配对不正确，再试一次")}pairLeft=pairRight=null;if(pairDone.length===q.pairs.length){drawQuiz();answer(!pairMistake,{matching:true});return}}drawQuiz()}for(const p of q.pairs){let b=button(p.zh,()=>pick("l",p.id),pairDone.includes(p.id)?"passed":pairLeft===p.id?"on":"");b.disabled=pairDone.includes(p.id);l.append(b)}for(const p of quizOptions){let b=button(p.en,()=>pick("r",p.id),pairDone.includes(p.id)?"passed":pairRight===p.id?"on":"");b.disabled=pairDone.includes(p.id);r.append(b)}grid.append(l,r);root.append(grid);return}
if(q.type==="word_speaking"){root.append(el("div","score",q.target_text));let b=button("开始录音",async()=>{if(running){record?.stop();return}b.textContent="停止录音";try{await capture(q.target_text,res=>{b.disabled=true;if(res.score==null){b.disabled=false;b.textContent="重新录音";root.append(note(res.reason||"识别不可用，可使用替代题"));return}root.append(note("识别结果："+res.text+" · 匹配度 "+res.score+"%"));answer(res.score===100,{speech:res.text,score:res.score})})}catch(e){b.textContent="重新录音";notify(e.message)}},"primary");root.append(b);foot.append(button("不方便录音，改做等价题",()=>{if(running)return notify("请先停止录音");quizVersion=course.quiz_fallbacks.find(x=>x.id===q.fallback_question_id);quizOptions=[];drawQuiz()}));return}
if(q.type==="audio_meaning_mcq")root.append(button("播放单词发音",()=>speech(q.target_text),"primary"));
if(q.type==="video_cloze"){const raw=bounds(q.cue_ids),b=raw&&shiftedRange(...raw),media=course.media?.video_url;if(b&&b[1]>b[0]&&media){quizVideo=el("video");quizVideo.controls=true;quizVideo.playsInline=true;quizVideo.style.width="100%";quizVideo.style.maxHeight="25vh";let qh=null;const url=new URL(media,location.href);if(/\.m3u8(?:[?#]|$)/i.test(url.href)&&!quizVideo.canPlayType("application/vnd.apple.mpegurl")&&window.Hls?.isSupported()){qh=new Hls();qh.loadSource(url.href);qh.attachMedia(quizVideo)}else quizVideo.src=url.href;quizVideo._cleanup=()=>qh?.destroy();quizVideo.ontimeupdate=()=>{if(quizVideo.currentTime>=b[1]/1000)quizVideo.pause()};root.append(quizVideo,button("播放对应片段",()=>{try{quizVideo.currentTime=b[0]/1000;quizVideo.play().catch(()=>notify("视频播放失败"))}catch{notify("请等待视频加载")}}),note("视频片段按现有字幕区间播放"));}else root.append(note("视频片段暂不可用，请先补齐视频源。"));if(q.blank){let a=Array.from(q.blank.sentence);root.append(el("h3","",a.slice(0,q.blank.start_char).join("")+" _____ "+a.slice(q.blank.end_char).join("")))}}
if(!quizOptions.length)quizOptions=shuffle(q.options||[]);let opts=[];for(const opt of quizOptions){let b=button(opt.text,()=>{if(quizFeedback)return;quizChoice=opt.id;opts.forEach(([o,x])=>x.classList.toggle("selected",o.id===quizChoice));submit.disabled=false},"quizOption");opts.push([opt,b]);root.append(b)}const submit=button("提交",()=>{if(!quizChoice)return;let ok=q.correct_option_ids.includes(quizChoice);opts.forEach(([o,b])=>{b.disabled=true;b.classList.remove("selected");if(q.correct_option_ids.includes(o.id))b.classList.add("correct");else if(o.id===quizChoice)b.classList.add("incorrect")});quizVideo?.pause();answer(ok,{selected:quizChoice,substitute:q.id!==base.id})},"primary");submit.disabled=true;foot.append(submit)}
function cleanupQuizVideo(){if(quizVideo){quizVideo.pause();quizVideo._cleanup?.();quizVideo.removeAttribute("src");quizVideo.load();quizVideo=null}}
const originalNew=newQuestion;newQuestion=function(){cleanupQuizVideo();originalNew()};
let switchingEpisode=false,episodePickerToken=0;
function updateMovieEpisodeBar(){
 const bar=$("movieEpisodeBar"),p=course?.course;
 bar.hidden=!movieContext?.lessonPack||!p;
 if(bar.hidden)return;
 const n=Number(p.episode_number);
 $("movieEpisodeCurrent").textContent=(Number.isInteger(n)&&n>0?"第"+n+"集 · ":"")+(p.title_zh||p.title_en||"当前分集");
 $("movieEpisodePicker").disabled=switchingEpisode;
}
async function openMovieEpisodePicker(){
 if(!movieContext?.lessonPack||!course||switchingEpisode)return;
 if(running||VSAuto.active())return notify("请先结束跟读");
 const token=++episodePickerToken,current=course,dialog=$("studySheet"),body=$("studySheetBody");
 mobileSheet("全部分集",target=>target.append(note("正在读取已发布分集…")));
 if(!dialog.open)return;
 try{
  const episodes=await parent.VideoStudyCatalog.movieEpisodes(movieContext);
  if(token!==episodePickerToken||course!==current||!dialog.open||$("studySheetTitle").textContent!=="全部分集")return;
  body.replaceChildren();
  if(!episodes.length){body.append(note("暂无可选分集"),button("重新读取",()=>openMovieEpisodePicker()));return}
  body.append(note("共 "+episodes.length+" 集 · 任意选择，无需重新加载电影"));
  for(const item of episodes){
   const selected=item.id===current.course.id,n=Number(item.episode_number);
   const title=(Number.isInteger(n)&&n>0?"第"+n+"集 · ":"")+(item.title_zh||item.title_en||item.id);
   const b=mobileSheetRow(title,selected?"当前分集":item.completed?"已完成":"",e=>goStudyEpisode(item,e.currentTarget));
   b.disabled=selected;b.setAttribute("aria-current",selected?"true":"false");body.append(b);
  }
 }catch(e){
  if(token===episodePickerToken&&course===current&&dialog.open&&$("studySheetTitle").textContent==="全部分集"){body.replaceChildren(note(e.message||"选集读取失败"),button("重试",()=>openMovieEpisodePicker()))}
 }
}
$("movieEpisodePicker").onclick=openMovieEpisodePicker;
function nextStudyEpisode(){try{return (embeddedLesson||movieContext?.lessonPack)&&parent!==window&&parent.location.origin===location.origin?parent.VideoStudyCatalog?.nextEpisode(course.course.id):null}catch{return null}}
function movieEpisodeReuseReady(){
 if(nativeActive)return nativeReady&&(!movieContext||movieActivated)&&mediaType==="native-direct";
 if(thirdParty())return embedFullControl();
 return mediaType==="direct"&&video.readyState>=1&&!!(video.currentSrc||video.getAttribute("src"));
}
async function goStudyEpisode(next,trigger){
 if(!next||switchingEpisode||next.id===course?.course?.id)return;
 if(running||VSAuto.active())return notify("请先结束跟读");
 const catalog=parent.VideoStudyCatalog;
 if(!movieContext?.lessonPack||!catalog.sameMovieEpisode(course,next)){
  parent.location.hash=catalog.lessonHref(next);return;
 }
 // Same movie: never navigate away or tear down its active media session.
 if(!movieEpisodeReuseReady())return notify(thirdParty()?"当前线路尚不能自动跳转，请使用支持时间轴控制的播放器":"影片正在加载，请稍后选集");
 switchingEpisode=true;updateMovieEpisodeBar();if(trigger)trigger.disabled=true;
 const previous=course;
 try{
  const prepared=await catalog.prepareMovieEpisode(movieContext,next.id);
  if(course!==previous||!window.frameElement?.isConnected)return;
  if(!prepared)throw Error("所选分集尚未可用，请刷新选集");
  if(!movieEpisodeReuseReady())throw Error("当前播放器暂未就绪，请稍后重试");
  const p=JSON.parse(JSON.stringify(prepared.pack)),range=C.episodeBounds(p),adjusted=range&&shiftedRange(...range),duration=playbackDuration();
  if(!adjusted||!Number.isFinite(duration)||duration<=0||adjusted[1]<=adjusted[0]||range[1]+subtitleOffset*1000>duration*1000+1000)throw Error("所选分集时间超出当前影片版本，请核验字幕");
  if(previous.media?.video_url)p.media={...p.media,video_url:previous.media.video_url};
  void VSState.sync();
  if(!prepared.commit())return;
  pauseMedia();++episodePickerToken;if($("studySheet").open)$("studySheet").close();cleanupQuizVideo();if($("quiz").open)$("quiz").close();if($("dictionary").open)$("dictionary").close();
  ++dictToken;matchSession=null;savedReview=null;stopAt=null;loop=false;nativeSeekPending=null;mediaPlaying=false;
  // Keep the media object, decoder, session headers and buffering intact.
  install(p,false,true);content.scrollTop=0;
  if(!playRange(range[0],range[1]))throw Error("时间轴暂未就绪，请点击播放重试");
  notify("已切换至"+(p.course.title_zh||"下一集"));
 }catch(e){
  notify(e.message||"下一集加载失败，请重试");
 }finally{switchingEpisode=false;if(trigger)trigger.disabled=false;updateMovieEpisodeBar()}
}
function summary(){let st=C.stats(session,course.quiz.length),root=$("quizBody"),u=user();root.append(el("h2","","本课练习完成"),el("div","score",`${st.passed}/${st.total}`));let g=el("div","summary-grid");g.append(el("div","card",`首次正确率 ${st.firstRate}%`),el("div","card",`最终完成率 ${st.finalRate}%`),el("div","card",`重练 ${st.retries} 次`));root.append(g,el("h3","","需要巩固的内容"));for(const id of session.missed){let q=course.quiz.find(x=>x.id===id);if(q)root.append(el("article","card",q.prompt+" · "+q.explanation_zh))}let wids=new Set(course.quiz.filter(q=>session.missed.includes(q.id)).flatMap(q=>q.word_ids||[])),gids=new Set(course.quiz.filter(q=>session.missed.includes(q.id)).flatMap(q=>q.grammar_point_ids||[]));for(const w of course.words.filter(w=>wids.has(w.id)))root.append(el("div","card",w.lemma+" · "+w.meaning_zh));for(const g of course.grammar.filter(g=>gids.has(g.point_id)))root.append(el("div","card",g.point_id+" "+g.point_name+" · "+g.explanation_zh));if(!session.missed.length)root.append(note("全部首次答对"));local.set(key()+":lastSummary",{...st,date:Date.now(),missed:session.missed});$("quizFooter").append(button("完成学习",()=>{$("quiz").close();render()},"primary"));const next=nextStudyEpisode();if(next)$("quizFooter").append(button("学习下一集",e=>goStudyEpisode(next,e.currentTarget),"primary"));if(movieContext?.lessonPack)$("quizFooter").append(button("全部分集",()=>{$("quiz").close();openMovieEpisodePicker()}))}
function install(p,save=false,keepMedia=false){if(studyFullscreen)exitStudyFullscreen();if(running||VSAuto.active())throw Error("请先结束跟读");C.validate(p);course=p;subtitleOffset=loadSubtitleOffset();refreshSubtitlePreviews();active=-1;shadowIndex=0;session=null;tab="字幕";mobileSelected=0;mobileLoop=false;mobileToolsOpen=false;mobileUsageOpen.clear();mobileUsageFilter=false;$("title").textContent=`${p.course.title_en||""} · ${p.course.title_zh||""}`;$("meta").textContent=[p.course.series,p.course.source_content_id,p.course.cefr?"CEFR "+p.course.cefr:null,p.status==="published"?"正式课程":"审核测试版"].filter(Boolean).join(" · ");if(save&&!movieContext)local.set("vs-v1:imported",p);if(!keepMedia){if(p.media?.video_url)setMedia(p.media.video_url);else if(p.media?.bilibili_url)setBiliSource(p.media.bilibili_url);}$("sources").open=false;document.getElementById("vsPlayEpisode")?.remove();if(!movieContext?.lessonPack&&Number.isInteger(p.media?.segment_start_ms)&&Number.isInteger(p.media?.segment_end_ms)){const b=button("播放本集",()=>playRange(p.media.segment_start_ms,p.media.segment_end_ms),"primary");b.id="vsPlayEpisode";$("meta").after(b)}VSState.setCourse(p.course.id,()=>{if(!running&&!$("quiz").open&&tab!=="跟读")render()},s=>{$("syncStatus").textContent=s});render()}
function exportCourseDraft(){if(!course?.subtitles?.length)return notify("请先导入课程并获取字幕");if(course.subtitles.some(c=>!String(c.en||"").trim()))return notify("当前课件缺少英文字幕；请先导入英文字幕再导出标准课程草稿");const draft={schemaVersion:"1.0",status:"draft",course:course.course,media:movieContext?{}:animationContext?{}:course.media||{},sourceTracks:course.sourceTracks||{},subtitles:course.subtitles,words:course.words||[],grammar:course.grammar||[],quiz:course.quiz||[],quiz_fallbacks:course.quiz_fallbacks||[]};const blob=new Blob([JSON.stringify(draft,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=(course.course?.id||"video-study-draft")+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify("课件草稿已导出；审核后再上传 R2")}
async function load(url){let token=++loading;formalLessonLoading=embeddedLesson;formalLessonError="";if(embeddedLesson&&!course)render();try{if(window.VSStorage.isRevisionPath(url)){
 if(window.parent===window){location.replace("/#/video-study");return;}
 if(!await parent.VideoStudyCatalog?.allowLessonPath(url))throw Error("游客每个系列仅开放前3集，请登录后学习全部课程");
 }const p=await window.VSStorage.readPack(url);if(token!==loading)return;formalLessonLoading=false;install(p);if(p.sourceTracks?.error)notify(p.sourceTracks.error);else if(!embeddedLesson)notify("课程已载入")}catch(e){if(token===loading){formalLessonLoading=false;if(embeddedLesson){formalLessonError=e.message||"课程读取失败";render();if(course)notify("课程更新失败，请重试")}else{$("sources").open=true;notify("课程加载失败："+e.message+"；请导入标准 JSON")}}}}

async function readSubtitleFile(file){if(!file||file.size>10*1024*1024)throw Error("字幕文件为空或超过10MB");return M.parseText(await file.text())}
function importedHighlights(text,words){const source=String(text||""),lower=source.toLowerCase(),candidates=[];for(const w of words||[]){if(!["high","medium","low"].includes(w.frequency))continue;for(const form of new Set([w.surface,w.lemma].filter(Boolean).map(String))){candidates.push({word:w,form})}}candidates.sort((a,b)=>b.form.length-a.form.length);for(const item of candidates){const needle=item.form.toLowerCase(),at=lower.indexOf(needle);if(at<0)continue;if(!needle.includes(" ")&&(/[A-Za-z0-9]/.test(source[at-1]||"")||/[A-Za-z0-9]/.test(source[at+needle.length]||"")))continue;const start=Array.from(source.slice(0,at)).length,end=start+Array.from(source.slice(at,at+needle.length)).length;return[{word_id:item.word.id,start_char:start,end_char:end,surface:Array.from(source).slice(start,end).join("")}]}return[]}
function applyImportedCues(cues,language){ensureDraftCourse();if(viewingMode){const valid=M.normalizeRuntimeTrack(cues);if(!valid.length)throw Error("没有可导入的有效字幕");course.sourceTracks={...(course.sourceTracks||{}),[language]:valid};course.subtitles=M.runtimeSubtitles(course.sourceTracks.en,course.sourceTracks.zh,C.subtitlePreviews);runtimeTrackState[language]="loaded";refreshSubtitlePreviews();active=-1;mobileSelected=0;refreshAnimationWords();refreshRuntimeStatus();syncSubtitleTime(currentTime());return;}const valid=(cues||[]).filter(c=>Number.isFinite(c.start_ms)&&Number.isFinite(c.end_ms)&&c.end_ms>c.start_ms&&String(c.text||"").trim());if(!valid.length)throw Error("没有可导入的有效字幕");if(language==="zh"){course.sourceTracks={...(course.sourceTracks||{}),zh:valid.map(c=>({start_ms:c.start_ms,end_ms:c.end_ms,text:c.text})).sort((a,b)=>a.start_ms-b.start_ms)};const en=course.subtitles.filter(c=>c.en);if(en.length){const paired=C.subtitlePreviews(en,course.sourceTracks.zh),byId=new Map(en.map((c,i)=>[c.id,paired[i]||""]));course.subtitles=course.subtitles.map(c=>c.en?{...c,zh:byId.get(c.id)||""}:c)}else{course.subtitles=valid.map((c,i)=>({id:"auto_"+String(i+1).padStart(5,"0"),start_ms:c.start_ms,end_ms:c.end_ms,en:"",zh:c.text,highlights:[]}))}}else{const old=course.subtitles||[],merged=M.mergeEnglishCues(old,valid,"imp_"+Date.now()),oldZh=course.sourceTracks?.zh||old.filter(c=>c.zh).map(c=>({start_ms:c.start_ms,end_ms:c.end_ms,text:c.zh})),paired=C.subtitlePreviews(merged,oldZh);course.subtitles=merged.map((c,i)=>({...c,zh:paired[i]||"",highlights:importedHighlights(c.en,course.words)}));course.sourceTracks={...(course.sourceTracks||{}),en:merged.map(c=>({start_ms:c.start_ms,end_ms:c.end_ms,text:c.en})),zh:oldZh}}refreshSubtitlePreviews();active=-1;render();notify("已载入 "+valid.length+" 条"+(language==="zh"?"中文字幕":"英文字幕")+"；保留原课程字幕 ID、词汇、语法和测验引用")}
async function fetchBiliSubtitles(){if(nativeActive){nativeSend({action:"cc"});return;}const source=M.identifySource($("videoUrl").value);if(source.type!=="bilibili")throw Error("请先输入 B站 BV 号或视频链接");const base="/.netlify/functions/bili-cc-lab?bvid="+encodeURIComponent(source.bvid)+"&p="+source.p;const r=await fetch(base,{cache:"no-store"}),d=await r.json();if(!r.ok)throw Error(d.error||"B站字幕获取失败");const tracks=d.tracks||[];if(!tracks.length)throw Error("没有可读取的 CC 轨道；该视频可能需要登录或未开放字幕");const en=tracks.find(t=>/^en(?:-|$)/i.test(t.lan)||/英语|英文/i.test(t.label)),zh=tracks.find(t=>/^zh(?:-|$)/i.test(t.lan)||/中文/i.test(t.label));let loaded=0;if(en){const q=await fetch(base+"&lan="+encodeURIComponent(en.lan),{cache:"no-store"}),x=await q.json();if(!q.ok)throw Error(x.error||"英文字幕正文读取失败");applyImportedCues((x.cues||[]).map(c=>({start_ms:Math.round(c.from*1000),end_ms:Math.round(c.to*1000),text:c.content})),"en");loaded+=(x.cues||[]).length}if(zh){const q=await fetch(base+"&lan="+encodeURIComponent(zh.lan),{cache:"no-store"}),x=await q.json();if(!q.ok)throw Error(x.error||"中文字幕正文读取失败");applyImportedCues((x.cues||[]).map(c=>({start_ms:Math.round(c.from*1000),end_ms:Math.round(c.to*1000),text:c.content})),"zh")}if(!en&&!zh)throw Error("已读取字幕轨道，但未找到可识别的英文或中文轨道");notify("B站字幕读取完成："+(en?.label||"无英文")+" / "+(zh?.label||"无中文")+"；英文 "+loaded+" 句");}
async function fetchVsub(){const source=M.identifySource($("videoUrl").value);if(source.type!=="bilibili")throw Error("VSub 目前仅用于 B站视频");const id=$("vsubId").value.trim();if(!id)throw Error("VSub 当前需要先在其页面选定字幕记录并填写 jimakuId");const lan=$("vsubLanguage").value||"en-US";const r=await fetch("/.netlify/functions/vsub-jimaku?bvid="+encodeURIComponent(source.bvid)+"&p="+source.p+"&lan="+encodeURIComponent(lan)+"&jimakuId="+encodeURIComponent(id));const d=await r.json();if(!r.ok)throw Error(d.error||"VSub 获取失败");applyImportedCues((d.cues||[]).map(c=>({start_ms:Math.round(c.from*1000),end_ms:Math.round(c.to*1000),text:c.content})),/^zh/i.test(lan)?"zh":"en");notify("VSub 已获取 "+d.cues.length+" 句");}
async function readHlsSubtitleTrack(track){const tr=await fetch(track.url,{signal:AbortSignal.timeout(12000)});if(!tr.ok)throw Error(track.name+" 字幕播放列表读取失败 HTTP "+tr.status);const playlist=await tr.text();let cues=M.parseText(playlist);if(!cues.length){const segments=M.parseHlsSegments(playlist,track.url);for(const seg of segments){const sr=await fetch(seg.url,{signal:AbortSignal.timeout(12000)});if(!sr.ok)continue;const parsed=M.parseText(await sr.text());cues.push(...parsed.map(c=>({...c,start_ms:c.start_ms+seg.offset*1000,end_ms:c.end_ms+seg.offset*1000})))}}if(!cues.length)throw Error(track.name+" 字幕轨道没有可识别的 VTT/SRT 内容");return cues}
function hlsLanguage(track){
 const lang=String(track.lang||"").toLowerCase(),name=String(track.name||"");
 if(/^(en|eng)([-_]|$)/.test(lang)||/\bEnglish\b|英文/i.test(name))return "en";
 if(/^(zh|zho|chi|cmn)([-_]|$)/.test(lang)||/Chinese|中文|简体|繁體|繁体/i.test(name))return "zh";
 return "";
}
function refreshRuntimeStatus(){if(!course)return;$("mediaStatus").textContent=trackStatus();if(viewingMode){$("viewSubtitleStatus").textContent=trackStatus();$("meta").textContent=trackStatus();$("viewSubtitleStatus").hidden=true;}render();}
let movieSubtitleLoad=0,movieSubtitleMessage="";
async function loadPublishedMovieSubtitles(target){
 const serial=++movieSubtitleLoad,url=target.media?.video_url;
 const current=()=>course===target&&course.media?.video_url===url&&serial===movieSubtitleLoad;
 animationTracksPending=true;
 movieSubtitleMessage="正在读取已有整片双语字幕…";
 runtimeTrackState={en:"reading",zh:"reading"};refreshRuntimeStatus();
 try{
  const tracks=await VSStorage.readMovieTracks(movieContext.movieResourceId);
  if(!current())return;
  const duration=Number.isFinite(landscapeDuration)&&landscapeDuration>0?landscapeDuration:movieContext.duration;
  if(Number.isFinite(duration)&&duration>0&&tracks.end_ms>duration*1000+1000)throw Error("原电影与字幕时间轴不一致");
  // Install both independent original tracks at once, avoiding an interim render
  // of thousands of cues and preserving the absolute clocks.
  const en=M.normalizeRuntimeTrack(tracks.en),zh=M.normalizeRuntimeTrack(tracks.zh);
  if(en.length!==tracks.en.length||zh.length!==tracks.zh.length)throw Error("原始字幕轨道转换数量不一致");
  target.sourceTracks={...target.sourceTracks,en,zh};
  target.subtitles=M.runtimeSubtitles(en,zh,C.subtitlePreviews);
  runtimeTrackState={en:"loaded",zh:"loaded"};
  refreshSubtitlePreviews();active=-1;mobileSelected=0;
  movieSubtitleMessage="已关联原始整片双语字幕 · "+time(tracks.start_ms)+"–"+time(tracks.end_ms);
  if(tracks.coverage==="feature_only_no_end_credits")movieSubtitleMessage+="（正片，不含片尾）";
  for(const lang of ["en","zh"])subtitleDiagnostics.push({language:lang,name:"R2原始整片字幕",status:movieSubtitleMessage,count:target.sourceTracks[lang].length});
 }catch(e){if(current()){movieSubtitleMessage="整片字幕读取失败："+String(e.message||e).slice(0,180);subtitleDiagnostics.push({name:"R2整片字幕",status:movieSubtitleMessage});for(const lang of ["en","zh"])runtimeTrackState[lang]=target.sourceTracks?.[lang]?.length?"loaded":"error";}}
 finally{
  if(current()){
   animationTracksPending=false;refreshRuntimeStatus();syncSubtitleTime(currentTime());
   const missing=["en","zh"].some(lang=>!course.sourceTracks?.[lang]?.length);
   if(nativeReady&&mediaType==="native-direct"&&missing){directSubtitleAttempt=1;requestNativeTracks()}
   else if(!nativeActive&&missing&&/\.m3u8(?:[?#]|$)/i.test(url||""))void autoHlsTracks(url);
  }
 }
}
function trackStatus(){
 const en=course?.sourceTracks?.en?.length||course?.subtitles?.filter(c=>c.en).length||0,zh=course?.sourceTracks?.zh?.length||course?.subtitles?.filter(c=>c.zh).length||0;
 const status=(lang,n)=>n?n+"句":runtimeTrackState[lang]==="reading"?"读取中":runtimeTrackState[lang]==="error"?"转换失败":runtimeTrackState[lang]==="missing"?"未取得":"待检测";
 return "英文字幕："+status("en",en)+" · 中文字幕："+status("zh",zh);
}
async function fetchHlsSubtitles({automatic=false,url=$("videoUrl").value.trim()}={}){
 if(!url)throw Error("请先填写 M3U8 地址");
 const activeCourse=course;
 const stillCurrent=()=>course===activeCourse&&course?.media?.video_url===url;
 const response=await fetch(url,{signal:AbortSignal.timeout(12000),credentials:"omit"});
 if(!response.ok)throw Error("M3U8 请求失败 HTTP "+response.status);
 const tracks=M.parseHlsSubtitleTracks(await response.text(),url),failures=[];
 for(const lang of ["en","zh"]){
  if(!stillCurrent())return;
  const present=course.sourceTracks?.[lang]?.length||course.subtitles?.some(c=>String(c[lang]||"").trim());
  if(automatic&&present)continue;
  const track=tracks.find(t=>hlsLanguage(t)===lang);
  if(!track){failures.push(lang+"轨道不存在");continue;}
  try{
    const cues=await readHlsSubtitleTrack(track);
    if(!stillCurrent())return;
    if(automatic&&(course.sourceTracks?.[lang]?.length||course.subtitles?.some(c=>String(c[lang]||"").trim())))continue;
    applyImportedCues(cues,lang);
  }catch(e){failures.push(lang+"轨道读取失败");}
 }
 if(!stillCurrent())return;
 $("mediaStatus").textContent=trackStatus();
 if(movieContext)$("meta").textContent="光影课堂 · "+trackStatus();
 if(!automatic||failures.length)notify(trackStatus()+(failures.length?"；"+failures.join(" / ")+"。可导入已获准使用的SRT/VTT":""));
}
function requestNativeTracks(){if(!nativeActive||mediaType!=="native-direct"||animationTracksPending)return;const en=!(course?.sourceTracks?.en?.length||course?.subtitles?.some(c=>c.en)),zh=!(course?.sourceTracks?.zh?.length||course?.subtitles?.some(c=>c.zh));if(!en&&!zh){notify(trackStatus());return}if(en)runtimeTrackState.en="reading";if(zh)runtimeTrackState.zh="reading";nativeSend({action:"direct_cc",en,zh});refreshRuntimeStatus();}
async function autoHlsTracks(url){
 try{await fetchHlsSubtitles({automatic:true,url})}catch(e){
  if(course?.media?.video_url!==url)return;
  $("mediaStatus").textContent=trackStatus()+"；未能自动读取 HLS 字幕";
  if(movieContext)$("meta").textContent="光影课堂 · "+trackStatus();
  notify(trackStatus()+"；字幕不可读取，可手动导入已授权字幕。")
 }
}



$("fetchBiliCC").onclick=()=>fetchBiliSubtitles().catch(e=>notify(e.message));$("fetchVsub").onclick=()=>fetchVsub().catch(e=>notify(e.message));$("fetchHlsCC").onclick=()=>{if(nativeActive&&mediaType==="native-direct")requestNativeTracks();else fetchHlsSubtitles().catch(e=>notify(e.message))};$("subtitleFile").onchange=async e=>{try{const cues=await readSubtitleFile(e.target.files[0]);applyImportedCues(cues,$("subtitleLanguage").value)}catch(x){notify(x.message)}};
$("studySheetClose").onclick=()=>$("studySheet").close();$("studySheet").addEventListener("click",e=>{if(e.target===$("studySheet")){const r=e.target.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)e.target.close()}});matchMedia("(max-width:740px)").addEventListener("change",()=>render());$("syncNow").onclick=()=>VSState.sync();tabs.forEach(t=>$("tabs").append(button(t,()=>showTab(t))));if(viewingMode){document.documentElement.classList.add(animationContext?"animation-watch-mode":"movie-watch-mode");$("tabs").hidden=false;$("viewSubtitleStatus").hidden=!!movieContext;}$("settings").onclick=()=>{$("sources").open=!$("sources").open};$("loadVideo").onclick=()=>{const value=$("videoUrl").value.trim();try{const source=M.identifySource(value);if(source.type==="bilibili"){if(course)course.media={...course.media,bilibili_url:value};setBiliSource(value)}else{if(course)course.media={...course.media,video_url:value};setMedia(value)}}catch(e){notify(e.message)}};$("loadUrl").onclick=()=>load($("courseUrl").value);$("exportCourseDraft").onclick=exportCourseDraft;$("courseFile").onchange=async e=>{try{++loading;install(JSON.parse(await e.target.files[0].text()),true);notify("本地课程已导入")}catch(x){notify(x.message)}};$("closeDict").onclick=()=>$("dictionary").close();$("dictionary").addEventListener("close",()=>dictToken++);$("quiz").addEventListener("close",()=>{matchSession=null;savedReview=null;$("quiz").classList.remove("word-match-quiz")});$("exitQuiz").onclick=()=>{if(running)return notify("请先停止录音");cleanupQuizVideo();$("quiz").close();render()};$("quiz").addEventListener("cancel",e=>{if(running)e.preventDefault();else cleanupQuizVideo()});document.documentElement.classList.toggle("study-embedded-lesson",new URLSearchParams(location.search).get("embed")==="1");initStudyFullscreen();if(animationStudyMode){
 if(!animationContext){notify("动画会话已结束，请返回课程");}
 else{
  const back=document.querySelector(".study-back");back.href="#";back.onclick=e=>{e.preventDefault();nativeClose();animationContext.back()};
  animationTracksPending=true;
  install({schemaVersion:"1.0",status:"draft",course:animationContext.meta,media:{video_url:animationContext.url},sourceTracks:{en:[],zh:[]},subtitles:[],words:[],grammar:[],quiz:[],quiz_fallbacks:[]});
  const selectSource=document.createElement("select");selectSource.setAttribute("aria-label","视频线路和画质");for(const x of animationContext.choices){const o=document.createElement("option");o.value=x.url;o.textContent=x.label;selectSource.append(o)}selectSource.onchange=()=>setMedia(selectSource.value);$("sources").append(selectSource,button("完成观看",()=>{animationContext.complete();notify("已记录观看完成")}));
  const target=course;void (async()=>{try{const read=async url=>{if(!url)return [];const u=new URL(url,location.href);if(u.origin!==location.origin)return [];const r=await fetch(u.href,{signal:AbortSignal.timeout(12000)});return r.ok?M.parseText(await r.text()):[]};const en=await read(animationContext.englishUrl);if(course!==target)return;if(en.length)applyImportedCues(en,"en");const both=await read(animationContext.bilingualUrl);if(course!==target)return;const zh=both.map(c=>({...c,text:c.text.split("\n").filter(line=>/[\u3400-\u9fff]/.test(line)).join("\n")})).filter(c=>c.text.trim());if(zh.length)applyImportedCues(zh,"zh");}catch{}finally{animationTracksPending=false;if(course===target&&nativeReady){directSubtitleAttempt=1;requestNativeTracks()}}})();
 }
}else if(movieStudyMode){
 setupWebMovieSource();
 if(!movieContext){notify("影片会话已结束，请返回原页面");}
 else{
  const back=document.querySelector(".study-back");back.href="#";back.setAttribute("aria-label","返回原嵌入播放器");back.onclick=e=>{e.preventDefault();nativeClose();movieContext.back();};
  const draft={schemaVersion:"1.0",status:"draft",course:movieContext.meta,media:{video_url:movieContext.url},sourceTracks:{en:[],zh:[]},subtitles:[],words:[],grammar:[],quiz:[],quiz_fallbacks:[]};
   if(movieContext.lessonPack){document.documentElement.classList.add("movie-study-lesson");const p=JSON.parse(JSON.stringify(movieContext.lessonPack));if(movieContext.embedded){install(p,false,true);startEmbeddedMovie();render();}else{p.media={...p.media,video_url:movieContext.url};install(p);}back.setAttribute("aria-label","返回分集目录");$("courseUrl").value=""}else{animationTracksPending=!!movieContext.movieResourceId;if(movieContext.embedded){install(draft,false,true);startEmbeddedMovie();render();}else install(draft);$("meta").textContent="光影课堂 · "+trackStatus();$("viewSubtitleStatus").textContent=trackStatus();$("courseUrl").value="";if(animationTracksPending)void loadPublishedMovieSubtitles(course);}
  setupWebLocal();
 }
}else{let url=new URLSearchParams(location.search).get("lesson")||"/data/video-study/three-kingdoms/C0013397.json";$("courseUrl").value=url;if(!embeddedLesson)render();let saved=local.get("vs-v1:imported",null);if(saved&&!new URLSearchParams(location.search).has("lesson")){try{install(saved)}catch{load(url)}}else load(url);}

})();
