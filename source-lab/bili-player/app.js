'use strict';
const $=id=>document.getElementById(id),v=$('video');
let player,blob,seq=0,trackSeq=0,cues=[],active=-1,selected=-1,loop=false,dashPromise,hlsPromise,hlsPlayer;
const stamp=t=>Number.isFinite(t)?String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0'):'--:--';
function log(s){$('log').textContent+='\n['+new Date().toLocaleTimeString()+'] '+s;$('log').scrollTop=$('log').scrollHeight}
function status(s){$('status').textContent=s;log(s)}
function loopUI(){$('loop').textContent='循环：'+(loop?'开':'关');$('loop').setAttribute('aria-pressed',String(loop))}
function reset(){if(hlsPlayer){hlsPlayer.destroy();hlsPlayer=null}if(player){player.reset();player=null}v.pause();v.removeAttribute('src');v.load();if(blob)URL.revokeObjectURL(blob);blob=null}
function clear(){trackSeq++;$('tracks').replaceChildren();setCues([])}
function dashLib(){if(window.dashjs)return Promise.resolve(window.dashjs);if(!dashPromise)dashPromise=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/dashjs@4.7.4/dist/dash.all.min.js';s.onload=()=>window.dashjs?ok(window.dashjs):no(Error('dash.js 初始化失败'));s.onerror=()=>no(Error('dash.js CDN 加载失败'));document.head.append(s)}).catch(e=>{dashPromise=null;throw e});return dashPromise}

function hlsLib(){if(window.Hls)return Promise.resolve(window.Hls);if(!hlsPromise)hlsPromise=new Promise((ok,no)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js';script.onload=()=>window.Hls?ok(window.Hls):no(Error('HLS 初始化失败'));script.onerror=()=>no(Error('HLS 库加载失败'));document.head.append(script)}).catch(e=>{hlsPromise=null;throw e});return hlsPromise}
function httpsUrl(value,base){if(typeof value!=='string'||!value.trim())throw Error('空地址');const u=new URL(value,base);if(u.protocol!=='https:'||u.username||u.password)throw Error('仅支持无内嵌凭据的 HTTPS 地址');return u}
function mediaType(u){return /\.m3u8$/i.test(u.pathname)?'hls':/\.mpd$/i.test(u.pathname)?'dash':/\.(mp4|webm)$/i.test(u.pathname)?'mp4':null}
function isBili(value){if(/^BV[0-9a-z]+$/i.test(value))return true;try{const h=new URL(value).hostname;return h==='bilibili.com'||h.endsWith('.bilibili.com')||h==='b23.tv'}catch{return false}}
async function resolveOther(value){
 if(/^movie:[a-z0-9-]{1,100}$/.test(value)){
  const r=await fetch('/.netlify/functions/movie-stream?id='+encodeURIComponent(value.slice(6)),{cache:'no-store'}),d=await r.json();
  if(!r.ok)throw Error(d.error||'影片接口 '+r.status);
  return {title:d.title||'影片动态线路',source:{type:'hls',url:httpsUrl(d.url).href},temporary:true};
 }
 const u=httpsUrl(value),type=mediaType(u);
 if(type)return {title:'授权媒体',source:{type,url:u.href}};
 const r=await fetch(u.href,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('页面请求 HTTP '+r.status);
 const contentType=r.headers.get('content-type')||'',base=httpsUrl(r.url||u.href);
 if(/mpegurl/i.test(contentType))return {title:'HLS 动态线路',source:{type:'hls',url:base.href}};
 if(!/html|json/i.test(contentType))throw Error('未识别到公开 HTML 或媒体清单');
 const body=await r.text();
 if(body.length>2000000)throw Error('页面内容过大');
 const candidates=[];
 if(/json/i.test(contentType)){const data=JSON.parse(body);for(const x of [data.url,data.contentUrl,data.src])if(typeof x==='string')candidates.push(x)}
 else{
  const doc=new DOMParser().parseFromString(body,'text/html');
  for(const el of doc.querySelectorAll('video[src],video source[src],meta[property="og:video"],meta[property="og:video:url"],meta[property="og:video:secure_url"]'))candidates.push(el.getAttribute('src')||el.getAttribute('content'));
  for(const el of doc.querySelectorAll('script[type="application/ld+json"]'))try{const j=JSON.parse(el.textContent);for(const x of [j,...(Array.isArray(j)?j:[]),...(Array.isArray(j['@graph'])?j['@graph']:[])])if(x&&typeof x.contentUrl==='string')candidates.push(x.contentUrl)}catch{}
 }
 const sources=candidates.flatMap(x=>{try{const a=httpsUrl(x,base.href),t=mediaType(a);return t?[{type:t,url:a.href}]:[]}catch{return []}});
 const source=sources.find(x=>x.type==='hls')||sources[0];
 if(!source)throw Error('公开页面未声明可识别媒体；此站需独立授权接口适配');
 return {title:'公开媒体线路',source,temporary:true};
}

async function source(s,n){reset();if(s.type==='hls'){if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=s.url;v.load()}else{const Hls=await hlsLib();if(n!==seq)return;if(!Hls.isSupported())throw Error('浏览器不支持 HLS');hlsPlayer=new Hls();hlsPlayer.on(Hls.Events.ERROR,(_,e)=>{if(n===seq&&e.fatal)status('HLS 失败：'+e.details+'；请检查媒体权限、网络或重新解析')});hlsPlayer.loadSource(s.url);hlsPlayer.attachMedia(v)}log('HLS 已初始化，等待浏览器加载');return}if(s.type==='dash'){const d=await dashLib();if(n!==seq)return;const u=s.mpd?(blob=URL.createObjectURL(new Blob([s.mpd],{type:'application/dash+xml'}))):s.url;player=d.MediaPlayer().create();player.on(d.MediaPlayer.events.ERROR,e=>status('DASH 失败：'+(e?.error?.message||e?.error?.code||'网络或媒体限制')));player.initialize(v,u,false);log('DASH 初始化，等待浏览器加载')}else{v.src=s.url;if(s.url.startsWith('blob:'))blob=s.url;v.load();log('媒体地址已设置，等待浏览器加载')}}
function parse(t){let a;try{const j=JSON.parse(t);a=(Array.isArray(j)?j:j.body||j.cues||[]).map(s=>({start:Number(s.start??s.from),end:Number(s.end??s.to),text:[s.en??s.content??s.text,s.zh].filter(Boolean).join('\n')}))}catch{const sec=s=>s.trim().replace(',','.').split(':').map(Number).reduce((p,n)=>p*60+n,0);a=t.replace(/\r/g,'').split(/\n\s*\n/).flatMap(b=>{const l=b.split('\n'),i=l.findIndex(x=>x.includes('-->'));if(i<0)return[];const [s,e]=l[i].split('-->');return[{start:sec(s),end:sec(e.trim().split(/\s/)[0]),text:l.slice(i+1).join('\n')}]})}return a.filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start&&c.text).sort((a,b)=>a.start-b.start)}
function setCues(a){cues=a;active=selected=-1;loop=false;loopUI();$('cues').replaceChildren();$('overlay').textContent='';if(!a.length){$('cues').textContent='尚无字幕';return}a.forEach((c,i)=>{const b=document.createElement('button'),t=document.createElement('small'),s=document.createElement('span');b.className='cue';t.textContent=stamp(c.start);s.textContent=c.text;b.append(t,s);b.onclick=()=>seek(i);$('cues').append(b)});log('字幕已载入：'+a.length+'句');sync()}
function seek(i){if(!cues[i]||!Number.isFinite(v.duration)){log('请先加载可播放媒体和字幕');return}selected=i;v.currentTime=cues[i].start;v.play().catch(e=>log(e.message));sync()}
function sync(){if(loop&&cues[selected]&&!v.paused&&v.currentTime>=cues[selected].end)v.currentTime=cues[selected].start;const i=cues.findIndex(c=>v.currentTime>=c.start&&v.currentTime<c.end);if(i!==active){$('cues').children[active]?.classList.remove('active');active=i;$('overlay').textContent=i<0?'':cues[i].text;if(i>=0){const b=$('cues').children[i];b.classList.add('active');b.scrollIntoView({block:'nearest'})}}$('clock').textContent=stamp(v.currentTime)+' / '+stamp(v.duration)}
$('resolve').onclick=async()=>{const n=++seq;reset();clear();$('resolve').disabled=true;status('正在动态解析…');try{const input=$('input').value.trim();if(!isBili(input)){const d=await resolveOther(input);if(n!==seq)return;$('title').textContent=d.title;$('direct').value=d.source.url;status('找到候选媒体，尚未验证播放');await source(d.source,n);return}const r=await fetch('/.netlify/functions/bili-player-lab?input='+encodeURIComponent($('input').value),{cache:'no-store'}),d=await r.json();if(n!==seq)return;if(!r.ok)throw Error(d.error||r.status);$('title').textContent=d.title;status(d.bvid+' / CID '+d.cid+'：'+(d.source?'找到候选媒体，尚未验证播放':'未取得媒体地址'));(d.notes||[]).forEach(log);for(const t of d.tracks||[]){const b=document.createElement('button');b.textContent='加载 '+(t.label||t.language);b.onclick=async()=>{const k=++trackSeq;try{const r=await fetch(t.url);if(!r.ok)throw Error('HTTP '+r.status);const a=parse(await r.text());if(k===trackSeq){setCues(a);if(!a.length)log('字幕为空')}}catch(e){log('字幕获取失败：'+e.message+'；可导入授权字幕文件')}};$('tracks').append(b)}if(!d.tracks?.length)log('未取得独立字幕轨道，不代表视频没有字幕');if(d.source)await source(d.source,n)}catch(e){if(n===seq)status('解析失败：'+e.message)}finally{$('resolve').disabled=false}};
$('load').onclick=async()=>{try{const u=new URL($('direct').value);if(u.protocol!=='https:')throw Error('仅接受 HTTPS 地址');const n=++seq;clear();$('title').textContent='授权媒体测试';await source({type:mediaType(u)||'mp4',url:u.href},n)}catch(e){status(e.message)}};
$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;const n=++seq;clear();$('title').textContent=f.name;await source({type:'mp4',url:URL.createObjectURL(f)},n)};
$('subs').onchange=async e=>{const f=e.target.files[0];if(f){const k=++trackSeq,a=parse(await f.text());if(k===trackSeq)setCues(a)}};$('clear').onclick=()=>{trackSeq++;setCues([])};
$('prev').onclick=()=>seek(Math.max(0,(active>=0?active:selected)-1));$('next').onclick=()=>seek(Math.min(cues.length-1,(active>=0?active:selected)+1));$('repeat').onclick=()=>seek(Math.max(0,active>=0?active:selected));$('loop').onclick=()=>{if(!cues.length)return;loop=!loop;if(loop)seek(Math.max(0,active>=0?active:selected));loopUI()};$('speed').onchange=()=>{v.playbackRate=Number($('speed').value)};
for(const e of ['timeupdate','seeked','durationchange'])v.addEventListener(e,sync);v.addEventListener('loadedmetadata',()=>status('媒体元数据已加载：'+stamp(v.duration)));v.addEventListener('playing',()=>status('浏览器已开始播放；请检查声音和画面'));v.addEventListener('error',()=>{if(v.error)status('媒体失败：'+v.error.code+' '+(v.error.message||'检查网络、跨域和媒体权限'))});
