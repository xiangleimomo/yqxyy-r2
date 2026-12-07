(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { lesson:null, en:[], zh:[], rows:[], active:-1, caption:'both', panel:'subtitles', mode:'learning', loop:false, hls:null, recorder:null, chunks:[], recordUrl:null, toastTimer:null };
  const video = $('video');
  const safeUrl = value => { try { const u = new URL(value, location.origin+'/'); return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password ? u.href : ''; } catch { return ''; } };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clock = n => { n=Math.max(0,Number(n)||0); return [Math.floor(n/3600),Math.floor(n%3600/60),Math.floor(n%60)].filter((v,i)=>i===0&&v===0?false:true).map(v=>String(v).padStart(2,'0')).join(':') || '00:00'; };
  function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
  function parseTime(value){const s=String(value).trim().replace(',','.').split(':').map(Number);if(s.some(n=>!Number.isFinite(n)))return NaN;return s.reduce((a,n)=>a*60+n,0);}
  function parseSubs(raw){
    const text=String(raw||'').replace(/^\uFEFF/,'').replace(/\r/g,'').replace(/<\/?(?!\d)[^>]*>/g,'');
    const blocks=text.replace(/^WEBVTT[^\n]*\n/,'').split(/\n\s*\n/); const out=[];
    for(const block of blocks){const lines=block.split('\n');const i=lines.findIndex(line=>line.includes('-->'));if(i<0)continue;const m=lines[i].match(/((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})/);if(!m)continue;const start=parseTime(m[1].replace(',','.')),end=parseTime(m[2].replace(',','.'));const content=lines.slice(i+1).join('\n').replace(/<[^>]*>/g,'').trim();if(Number.isFinite(start)&&end>start&&content)out.push({start,end,text:content});}
    return out.sort((a,b)=>a.start-b.start);
  }
  function pairRows(){
    const offset=Number(state.lesson?.englishOffset||0), zoff=Number(state.lesson?.chineseOffset||0);
    state.rows=state.en.map(c=>{const start=Math.max(0,c.start+offset),end=Math.max(start+.05,c.end+offset);const matches=state.zh.filter(z=>Math.min(end,z.end+zoff)-Math.max(start,z.start+zoff)>.04);return {start,end,en:c.text,zh:[...new Set(matches.map(z=>z.text))].join('\n')};});
    renderSubtitles();renderShadowing();$('panelCount').textContent=state.rows.length+' 句';$('recordToggle').disabled=!state.rows.length;
  }
  function wordButtons(text){return String(text||'').split(/(\b[A-Za-z][A-Za-z'-]*\b)/g).map(part=>/^[A-Za-z][A-Za-z'-]*$/.test(part)?'<button class="word-token" type="button" data-word="'+escapeHtml(part)+'">'+escapeHtml(part)+'</button>':escapeHtml(part)).join('');}
  function renderSubtitles(){
    const list=$('subtitleList');list.replaceChildren();
    if(!state.rows.length){list.innerHTML='<div class="panel-empty"><span class="empty-symbol">文</span><strong>字幕尚未载入</strong><p>载入课程配置，或导入本课的 VTT / SRT 字幕文件。</p></div>';return;}
    state.rows.forEach((r,i)=>{const row=document.createElement('article');row.className='transcript-row'+(i===state.active?' active':'');row.dataset.index=i;
      const top=document.createElement('div');top.className='transcript-row-top';const time=document.createElement('span');time.className='transcript-time';time.textContent=clock(r.start);const play=document.createElement('button');play.className='transcript-play';play.type='button';play.textContent='▶';play.setAttribute('aria-label','播放本句');top.append(time,play);
      const en=document.createElement('div');en.className='transcript-en';en.innerHTML=wordButtons(r.en);const zh=document.createElement('div');zh.className='transcript-zh';zh.textContent=r.zh;
      if(state.caption==='en')zh.hidden=true;if(state.caption==='zh')en.hidden=true;row.append(top,en,zh);row.addEventListener('click',e=>{const w=e.target.closest('[data-word]');if(w){lookupWord(w.dataset.word);return;}jump(i);});list.append(row);
    });
    if(state.active>=0){const active=list.querySelector('.active');active?.scrollIntoView({block:'nearest',behavior:'smooth'});}
  }
  function renderShadowing(){
    const list=$('shadowingList');list.replaceChildren();
    state.rows.forEach((r,i)=>{const row=document.createElement('div');row.className='shadow-row';const en=document.createElement('div');en.className='transcript-en';en.textContent=r.en;const zh=document.createElement('div');zh.className='transcript-zh';zh.textContent=r.zh;const actions=document.createElement('div');actions.className='shadow-actions';[['听原句',()=>jump(i)],['开始跟读',()=>{jump(i);startRecording();}],['循环本句',()=>{state.loop=true;$('loopLine').setAttribute('aria-pressed','true');jump(i);}]].forEach(([label,fn])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);actions.append(b);});row.append(en,zh,actions);list.append(row);});
  }
  function jump(i,autoplay=true){const r=state.rows[i];if(!r)return;if(!canControlVideo()){toast('当前第三方播放器不开放网页跳转控制；请使用 MP4 / M3U8 直链以启用逐句精听。');return;}state.active=i;video.currentTime=r.start;renderSubtitles();updateCaption();if(autoplay)video.play().catch(()=>{});}
  function canControlVideo(){return !video.hidden && !!video.currentSrc;}
  function updateCaption(){const r=state.rows[state.active];const show=!!r&&state.caption!=='off';$('captionOverlay').hidden=!show;if(!show)return;$('captionEn').textContent=state.caption==='zh'?'':r.en;$('captionZh').textContent=state.caption==='en'?'':r.zh;}
  function syncCurrent(){if(!state.rows.length||!canControlVideo())return;const t=video.currentTime;const selected=state.rows[state.active];if(state.loop&&selected&&t>=selected.end){video.currentTime=selected.start;return;}let lo=0,hi=state.rows.length-1,found=-1;while(lo<=hi){const mid=(lo+hi)>>1,r=state.rows[mid];if(t<r.start)hi=mid-1;else if(t>r.end)lo=mid+1;else{found=mid;break;}}if(found!==state.active){state.active=found;renderSubtitles();updateCaption();}}
  function setVideoSource(url,label='DIRECT VIDEO'){
    const safe=safeUrl(url);if(!safe){toast('视频链接无效，请使用 http 或 https 地址。');return;}
    if(state.hls){state.hls.destroy();state.hls=null;}video.pause();video.removeAttribute('src');video.load();$('embedPlayer').hidden=true;$('embedPlayer').src='';video.hidden=false;$('videoEmpty').hidden=true;$('playerSourceLabel').hidden=false;$('playerSourceLabel').textContent=label;
    if(/\.m3u8(?:$|\?)/i.test(safe)){
      if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=safe;
      else if(window.Hls?.isSupported()){state.hls=new Hls({enableWorker:true});state.hls.loadSource(safe);state.hls.attachMedia(video);state.hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)toast('HLS 播放失败：请检查链接权限或跨域设置。');});}
      else {toast('此浏览器不支持 HLS 播放。');return;}
    }else video.src=safe;
    if(!state.hls)video.load();video.addEventListener('loadedmetadata',()=>{$('videoEmpty').hidden=true;toast('视频已加载');},{once:true});video.addEventListener('error',()=>toast('视频加载失败。请确认链接可直接播放、支持跨域访问且没有 DRM 限制。'),{once:true});
  }
  function toEmbed(url){
    try{const u=new URL(url);const host=u.hostname.replace(/^www\./,'');
      if(host==='youtube.com'||host==='m.youtube.com'){const id=u.searchParams.get('v')||u.pathname.split('/').filter(Boolean).pop();return id?'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?enablejsapi=1&origin='+encodeURIComponent(location.origin):'';}
      if(host==='youtu.be'){const id=u.pathname.split('/').filter(Boolean)[0];return id?'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?enablejsapi=1&origin='+encodeURIComponent(location.origin):'';}
      if(host==='bilibili.com'||host==='m.bilibili.com'){const bvid=u.pathname.match(/BV[\w]+/i)?.[0];const aid=u.pathname.match(/av(\d+)/i)?.[1];const id=bvid?'bvid='+bvid:aid?'aid='+aid:'';return id?'https://player.bilibili.com/player.html?'+id+'&autoplay=0&high_quality=1&danmaku=0':'';}
      if(host.endsWith('b23.tv'))return '';
      return safeUrl(url);
    }catch{return '';}
  }
  function setEmbedSource(url){
    const embed=toEmbed(url);if(!embed){toast('无法识别此视频页面。请使用可嵌入地址，或提供 MP4 / M3U8 直链。');return;}
    if(state.hls){state.hls.destroy();state.hls=null;}video.pause();video.removeAttribute('src');video.load();video.hidden=true;$('embedPlayer').hidden=false;$('embedPlayer').src=embed;$('videoEmpty').hidden=true;$('captionOverlay').hidden=true;$('playerSourceLabel').hidden=false;$('playerSourceLabel').textContent='EXTERNAL EMBED';toast('已载入嵌入播放器。第三方平台的字幕跳转和播放控制可能受限。');
  }
  function loadSource(url){const u=safeUrl(url);if(!u)return toast('请输入有效视频链接。');if(/\.(mp4|m4v|webm|ogv)(?:$|\?)/i.test(u)||/\.m3u8(?:$|\?)/i.test(u)){setVideoSource(u,/\.m3u8/i.test(u)?'HLS STREAM':'DIRECT VIDEO');}else setEmbedSource(u);}
  async function loadLesson(url){
    const path=String(url||'').trim();if(!path)return toast('请输入 R2 课程 JSON 地址。');
    try{const res=await fetch(path,{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);const lesson=await res.json();await applyLesson(lesson);history.replaceState(null,'',location.pathname+'?lesson='+encodeURIComponent(path));toast('课程资料已载入');}
    catch(err){toast('课程加载失败：'+err.message);}
  }
  async function applyLesson(lesson){
    state.lesson=lesson||{};$('courseTitle').textContent=lesson.title||'视频精学';$('courseSeries').textContent=lesson.series||'视频精学';$('courseEpisode').textContent=lesson.episode?'Episode '+lesson.episode:'';$('courseCode').textContent=lesson.courseCode||lesson.id||'';$('courseState').textContent='R2 课程';
    const source=lesson.hlsUrl||lesson.videoUrl||lesson.embedUrl;if(lesson.hlsUrl)setVideoSource(lesson.hlsUrl,'HLS STREAM');else if(lesson.videoUrl)setVideoSource(lesson.videoUrl);else if(source)setEmbedSource(source);
    const [enRaw,zhRaw]=await Promise.all([lesson.subtitleUrl?fetchText(lesson.subtitleUrl):Promise.resolve(''),lesson.chineseSubtitleUrl?fetchText(lesson.chineseSubtitleUrl):Promise.resolve('')]);
    state.en=parseSubs(enRaw);state.zh=parseSubs(zhRaw);state.active=-1;pairRows();renderMaterials(lesson.materials||lesson);renderQuiz((lesson.materials||lesson).quiz);
  }
  async function fetchText(url){const u=safeUrl(url);if(!u)throw new Error('字幕地址无效');const res=await fetch(u);if(!res.ok)throw new Error('字幕加载失败 HTTP '+res.status);return res.text();}
  function renderMaterials(m){
    const words=Array.isArray(m.vocabulary)?m.vocabulary:[];const wl=$('wordsList');wl.replaceChildren();
    if(!words.length)wl.innerHTML='<div class="panel-empty"><span class="empty-symbol">Aa</span><strong>本课词汇待整理</strong><p>课程上传 vocabulary 后，将显示音标、词性、释义和例句。</p></div>';
    words.forEach(w=>{const card=document.createElement('article');card.className='content-card';const top=document.createElement('div');top.className='content-card-top';const title=document.createElement('strong');title.textContent=w.word||'';const phon=document.createElement('span');phon.className='phonetic';phon.textContent=[w.phonetic,w.partOfSpeech].filter(Boolean).join(' · ');const save=document.createElement('button');save.type='button';save.textContent='收藏';save.addEventListener('click',()=>saveWord(w.word));top.append(title,phon,save);const meaning=document.createElement('p');meaning.textContent=w.meaningZh||'';card.append(top,meaning);if(w.example){const ex=document.createElement('p');ex.className='example';ex.textContent=w.example;const zh=document.createElement('small');zh.textContent=w.exampleZh||'';ex.append(zh);card.append(ex);}wl.append(card);});
    const usage=$('usageList');usage.replaceChildren();const entries=[...(m.phrases||[]).map(x=>({...x,_kind:'短语'})),...(m.grammar||[]).map(x=>({...x,_kind:'语法'}))];
    if(!entries.length)usage.innerHTML='<div class="panel-empty"><span class="empty-symbol">用</span><strong>用法资料待整理</strong><p>课程上传 phrases 和 grammar 后，将在这里显示短语、句型和语法讲解。</p></div>';
    entries.forEach(x=>{const card=document.createElement('article');card.className='content-card';const top=document.createElement('div');top.className='content-card-top';const title=document.createElement('strong');title.textContent=x.phrase||x.title||'';const tag=document.createElement('span');tag.className='phonetic';tag.textContent=x._kind;const jumpBtn=document.createElement('button');jumpBtn.type='button';jumpBtn.textContent='定位例句';jumpBtn.addEventListener('click',()=>{if(Number.isInteger(x.cueIndex))jump(x.cueIndex);});top.append(title,tag,jumpBtn);const p=document.createElement('p');p.textContent=x.meaningZh||x.explanationZh||'';card.append(top,p);if(x.example){const ex=document.createElement('p');ex.className='example';ex.textContent=x.example;const zh=document.createElement('small');zh.textContent=x.exampleZh||'';ex.append(zh);card.append(ex);}usage.append(card);});
  }
  function renderQuiz(quiz){
    const root=$('quizContent');root.replaceChildren();const questions=Array.isArray(quiz?.questions)?quiz.questions:[];
    if(!questions.length){root.innerHTML='<div class="panel-empty"><span class="empty-symbol">✓</span><strong>测试题待录入</strong><p>课程配置中加入 quiz.questions 后，即可在这里完成测验。</p></div>';return;}
    questions.forEach((q,i)=>{const section=document.createElement('section');section.className='quiz-question';const title=document.createElement('strong');title.textContent=(i+1)+'. '+(q.question||'');section.append(title);(q.options||[]).forEach((opt,j)=>{const label=document.createElement('label');label.className='quiz-option';const radio=document.createElement('input');radio.type='radio';radio.name='quiz-'+i;radio.value=String(j);const text=document.createElement('span');text.textContent=opt;label.append(radio,text);section.append(label);});root.append(section);});
    const submit=document.createElement('button');submit.type='button';submit.className='button button-primary quiz-submit';submit.textContent='提交答案';const result=document.createElement('div');result.className='quiz-result';submit.addEventListener('click',()=>{let score=0,answered=0;questions.forEach((q,i)=>{const chosen=root.querySelector('input[name="quiz-'+i+'"]:checked');if(chosen){answered++;if(Number(chosen.value)===Number(q.answerIndex))score++;}});if(answered<questions.length){toast('请完成所有题目后提交。');return;}result.textContent='本次得分：'+score+' / '+questions.length;});root.append(submit,result);
  }
  function setMode(mode){state.mode=mode;document.querySelectorAll('[data-mode]').forEach(b=>{const active=b.dataset.mode===mode;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});$('learningPanel').hidden=mode!=='learning';$('shadowingPanel').hidden=mode!=='shadowing';$('testPanel').hidden=mode!=='test';$('panelKicker').textContent=mode==='learning'?'VIDEO LEARNING':mode==='shadowing'?'SHADOWING':'TEST';$('panelTitle').textContent=mode==='learning'?'字幕精听':mode==='shadowing'?'跟读训练':'学习测试';$('panelCount').textContent=mode==='learning'?state.rows.length+' 句':mode==='shadowing'?state.rows.length+' 句':'课程练习';}
  function setPanel(name){state.panel=name;document.querySelectorAll('[data-panel]').forEach(b=>b.classList.toggle('active',b.dataset.panel===name));$('subtitlesView').hidden=name!=='subtitles';$('usageView').hidden=name!=='usage';$('wordsView').hidden=name!=='words';$('panelTitle').textContent=name==='subtitles'?'字幕精听':name==='usage'?'短语与语法':'本课词汇';}
  function setCaption(mode){state.caption=mode;document.querySelectorAll('[data-caption]').forEach(b=>b.classList.toggle('active',b.dataset.caption===mode));renderSubtitles();updateCaption();}
  function loadSubtitleFile(file,language){if(!file)return;const reader=new FileReader();reader.onload=()=>{const parsed=parseSubs(reader.result);if(language==='en')state.en=parsed;else state.zh=parsed;pairRows();toast((language==='en'?'英文':'中文')+'字幕已导入：'+parsed.length+' 条');};reader.onerror=()=>toast('字幕文件读取失败');reader.readAsText(file,'utf-8');}
  function saveWord(word){const key='sf-video-study-words';const list=JSON.parse(localStorage.getItem(key)||'[]');if(!list.includes(word))list.push(word);localStorage.setItem(key,JSON.stringify(list));toast('已收藏单词：'+word);}
  function saveSentence(i){const key='sf-video-study-sentences';const list=JSON.parse(localStorage.getItem(key)||'[]');const row=state.rows[i];if(row&&!list.some(x=>x.en===row.en)){list.push(row);localStorage.setItem(key,JSON.stringify(list));toast('已收藏句子');}}
  async function lookupWord(word){const local=(state.lesson?.materials?.vocabulary||[]).find(x=>String(x.word).toLowerCase()===word.toLowerCase());if(local){toast(word+' · '+(local.meaningZh||local.phonetic||'已收录'));return;}try{const res=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word));if(!res.ok)throw new Error();const data=await res.json();const meaning=data[0]?.meanings?.[0]?.definitions?.[0]?.definition||'未找到释义';toast(word+'：'+meaning.slice(0,110));}catch{toast('已选中 '+word+'，可在 Video Words 中补充本课释义。');}}
  async function startRecording(){
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast('当前浏览器不支持录音。');return;}
    if(state.recorder?.state==='recording'){state.recorder.stop();return;}
    try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});state.chunks=[];state.recorder=new MediaRecorder(stream);state.recorder.ondataavailable=e=>{if(e.data.size)state.chunks.push(e.data);};state.recorder.onstop=()=>{const blob=new Blob(state.chunks,{type:state.recorder.mimeType||'audio/webm'});if(state.recordUrl)URL.revokeObjectURL(state.recordUrl);state.recordUrl=URL.createObjectURL(blob);$('recordingPlayback').src=state.recordUrl;$('recordingPlayback').hidden=false;$('recordToggle').textContent='重新录音';$('recordingStatus').textContent='录音完成，可回放对照';stream.getTracks().forEach(t=>t.stop());};state.recorder.start();$('recordToggle').textContent='结束录音';$('recordingStatus').textContent='正在录音…';}
    catch(err){toast('无法使用麦克风：'+err.message);}
  }
  function wire(){
    $('sourceToggle').addEventListener('click',()=>$('sourcePanel').hidden=!$('sourcePanel').hidden);$('sourceClose').addEventListener('click',()=>$('sourcePanel').hidden=true);$('emptyAddSource').addEventListener('click',()=>$('sourcePanel').hidden=false);
    $('loadSource').addEventListener('click',()=>loadSource($('videoUrlInput').value));$('loadLesson').addEventListener('click',()=>loadLesson($('lessonConfigInput').value));
    document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));document.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>setPanel(b.dataset.panel)));document.querySelectorAll('[data-caption]').forEach(b=>b.addEventListener('click',()=>setCaption(b.dataset.caption)));
    $('englishSubtitleFile').addEventListener('change',e=>loadSubtitleFile(e.target.files[0],'en'));$('chineseSubtitleFile').addEventListener('change',e=>loadSubtitleFile(e.target.files[0],'zh'));
    $('playToggle').addEventListener('click',()=>{if(!canControlVideo())return toast('请先载入 MP4 / M3U8 视频源。');if(video.paused)video.play().catch(()=>{});else video.pause();});$('backFive').addEventListener('click',()=>{if(canControlVideo())video.currentTime=Math.max(0,video.currentTime-5);});$('forwardFive').addEventListener('click',()=>{if(canControlVideo())video.currentTime+=5;});$('previousLine').addEventListener('click',()=>jump(Math.max(0,state.active-1)));$('nextLine').addEventListener('click',()=>jump(Math.min(state.rows.length-1,state.active+1)));$('loopLine').addEventListener('click',()=>{state.loop=!state.loop;$('loopLine').setAttribute('aria-pressed',String(state.loop));toast(state.loop?'单句循环已开启':'单句循环已关闭');});$('playbackRate').addEventListener('change',e=>video.playbackRate=Number(e.target.value));$('volume').addEventListener('input',e=>video.volume=Number(e.target.value));$('fullscreen').addEventListener('click',()=>{const target=$('videoStage');if(target.requestFullscreen)target.requestFullscreen().catch(()=>{});});
    $('seekBar').addEventListener('input',e=>{if(canControlVideo()&&Number.isFinite(video.duration))video.currentTime=video.duration*Number(e.target.value)/1000;});
    video.addEventListener('timeupdate',()=>{syncCurrent();$('currentTime').textContent=clock(video.currentTime);if(Number.isFinite(video.duration))$('seekBar').value=String(Math.round(video.currentTime/video.duration*1000));});video.addEventListener('loadedmetadata',()=>$('duration').textContent=clock(video.duration));video.addEventListener('play',()=>$('playToggle').textContent='Ⅱ');video.addEventListener('pause',()=>$('playToggle').textContent='▶');video.addEventListener('ended',()=>{if(state.loop&&state.active>=0){video.currentTime=state.rows[state.active].start;video.play().catch(()=>{});}});
    $('recordToggle').addEventListener('click',startRecording);
  }
  async function readDemo(){
    const get=async path=>{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r.json();};
    const base='/data/three-kingdoms/';
    try{
      const episodes=await get(base+'episodes.json');
      const ep=episodes.find(e=>e.sourceContentId==='C0013411'&&e.status==='published'&&!e.legacyDuplicateOf);
      if(!ep)throw Error('R2 未找到已发布的 C0013411');
      const n=Number(ep.episodeId), v=ep.video||{};
      const lesson={id:'three-kingdoms-'+n,series:'三国演义',episode:ep.officialEpisodeNumber||n,courseCode:ep.sourceContentId,title:ep.title||'三国演义',hlsUrl:v.hlsUrl||'',videoUrl:v.mp4Url||v.directUrl||'',embedUrl:v.embedUrl||'',subtitleUrl:v.subtitleUrl||base+'subtitles/'+String(n).padStart(3,'0')+'.vtt',materials:{}};
      if(!lesson.hlsUrl&&!lesson.videoUrl&&!lesson.embedUrl)throw Error('该课程缺少可播放视频地址');
      await applyLesson(lesson);
      $('courseState').textContent='Little Fox · 只读复用';
      if(!state.rows.length)toast('已接入视频，但英文字幕尚不可用。');
    }catch(error){$('courseState').textContent='示范课待接入';$('videoEmpty').querySelector('strong').textContent='示范课程暂未就绪';toast('三国演义资源读取未完成：'+error.message);}
  }
  async function init(){
    wire();const params=new URLSearchParams(location.search);const lesson=params.get('lesson');if(lesson){$('lessonConfigInput').value=lesson;await loadLesson(lesson);}
    const saved=params.get('video');if(saved){$('videoUrlInput').value=saved;loadSource(saved);}else if(!lesson){await readDemo();}
  }
  document.addEventListener('DOMContentLoaded',init);
})();