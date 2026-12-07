(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { lesson:null, en:[], zh:[], rows:[], active:-1, caption:'both', panel:'subtitles', mode:'learning', loop:false, hls:null, recorder:null, chunks:[], recordUrl:null, toastTimer:null };
  const video = $('video');
  const safeUrl = value => { try { if(!String(value||'').trim())return '';const u = new URL(value, location.origin+'/'); return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password ? u.href : ''; } catch { return ''; } };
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
      const top=document.createElement('div');top.className='transcript-row-top';const time=document.createElement('span');time.className='transcript-time';time.textContent=clock(r.start);const play=document.createElement('button');play.className='transcript-play';play.type='button';play.textContent='▶';play.setAttribute('aria-label','播放本句');top.append(time,play,act('Usage',e=>{e.stopPropagation();setPanel('usage');state.usageIndex=i;renderUsage();}),act('收藏',e=>{e.stopPropagation();saveSentence(i);}));
      const en=document.createElement('div');en.className='transcript-en';en.innerHTML=wordButtons(r.en);const zh=document.createElement('div');zh.className='transcript-zh';zh.textContent=r.zh;
      if(state.caption==='en')zh.hidden=true;if(state.caption==='zh')en.hidden=true;row.append(top,en,zh);row.addEventListener('click',e=>{const w=e.target.closest('[data-word]');if(w){lookupWord(w.dataset.word);return;}jump(i);});list.append(row);
    });
    if(state.active>=0){const active=list.querySelector('.active');active?.scrollIntoView({block:'nearest',behavior:'smooth'});}
  }
  function renderShadowing(){
    const list=$('shadowingList');list.replaceChildren();
    state.rows.forEach((r,i)=>{const row=document.createElement('div');row.className='shadow-row';const en=document.createElement('div');en.className='transcript-en';en.textContent=r.en;const zh=document.createElement('div');zh.className='transcript-zh';zh.textContent=r.zh;const actions=document.createElement('div');actions.className='shadow-actions';[['听原句',()=>playSentence(i)],['开始跟读',()=>{if(canControlVideo())video.pause();startRecording();}],['循环本句',()=>{state.loop=true;$('loopLine').setAttribute('aria-pressed','true');jump(i);}]].forEach(([label,fn])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);actions.append(b);});row.append(en,zh,actions);list.append(row);});
  }
  function jump(i,autoplay=true){const r=state.rows[i];if(!r)return;if(!canControlVideo()){toast('当前第三方播放器不开放网页跳转控制；请使用 MP4 / M3U8 直链以启用逐句精听。');return;}state.stopAt=null;state.active=i;video.currentTime=r.start;renderSubtitles();updateCaption();if(autoplay)video.play().catch(()=>{});}
  function canControlVideo(){return !video.hidden && !!video.currentSrc;}
  function updateCaption(){const r=state.rows[state.active];const show=!!r&&state.caption!=='off'&&state.mode!=='test';$('captionOverlay').hidden=!show;if(!show)return;$('captionEn').textContent=state.caption==='zh'?'':r.en;$('captionZh').textContent=state.caption==='en'?'':r.zh;}
  function syncCurrent(){if(!state.rows.length||!canControlVideo())return;const t=video.currentTime;if(state.stopAt!=null&&t>=state.stopAt){video.pause();state.stopAt=null;return;}const selected=state.rows[state.active];if(state.loop&&selected&&t>=selected.end){video.currentTime=selected.start;return;}let lo=0,hi=state.rows.length-1,found=-1;while(lo<=hi){const mid=(lo+hi)>>1,r=state.rows[mid];if(t<r.start)hi=mid-1;else if(t>r.end)lo=mid+1;else{found=mid;break;}}if(found!==state.active){state.active=found;renderSubtitles();updateCaption();}}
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
    const [enRaw,zhRaw]=await Promise.all([lesson.subtitleUrl?fetchText(lesson.subtitleUrl).catch(()=>{toast('英文字幕读取失败；可检查本地 R2 代理或手动导入。');return '';}):Promise.resolve(''),lesson.chineseSubtitleUrl?fetchText(lesson.chineseSubtitleUrl).catch(()=>{toast('中文字幕尚不可用');return '';}):Promise.resolve('')]);
    state.en=parseSubs(enRaw);state.zh=parseSubs(zhRaw).map(c=>({...c,text:c.text.split('\n').filter(l=>/[\u3400-\u9fff]/.test(l)).join('\n')})).filter(c=>c.text);state.active=-1;state.usageIndex=0;state.testIndex=0;state.testType='quiz';pairRows();renderMaterials(lesson.materials||lesson);renderQuiz((lesson.materials||lesson).quiz);$('courseLevel').textContent=levelOf(lesson)?'CEFR '+levelLabel(lesson):'CEFR 未定级';$('courseLevel').title=lesson.cefrSource||'未提供官方定级';$('courseTitle').textContent=[lesson.title,lesson.titleZh].filter(Boolean).join(' · ')||'视频精学';
  }
  async function fetchText(url){const u=safeUrl(url);if(!u)throw new Error('字幕地址无效');const res=await fetch(u);if(!res.ok)throw new Error('字幕加载失败 HTTP '+res.status);return res.text();}

  const levels=['A1','A2','B1','B2','C1','C2'];
  const levelOf=x=>{const s=String(x?.cefr||x?.cefrLevel||x?.CEFRLevel||x?.level||'').toUpperCase().trim();return levels.includes(s)?s:''};
  const arr=x=>Array.isArray(x)?x:[];
  const mat=()=>state.lesson?.materials||state.lesson||{};
  const norm=s=>String(s||'').toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9'\s]/g,' ').replace(/\s+/g,' ').trim();
  const lex=s=>norm(s).match(/[a-z]+(?:'[a-z]+)?/g)||[];
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const act=(label,fn,cls='vs-small')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
  function readLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
  function writeLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{toast('本设备无法保存学习记录');return false}}
  const lessonKey=()=>String(state.lesson?.id||state.lesson?.courseCode||'manual');
  function speak(text,lang='en-US'){if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return toast('浏览器不支持单词朗读');const u=new SpeechSynthesisUtterance(text);u.lang=lang;speechSynthesis.cancel();speechSynthesis.speak(u)}

  function matchNotes(rows,notes){
    const tokens=s=>new Set(norm(s).match(/[a-z0-9]+/g)||[]);
    return arr(notes).map(note=>{
      if(Number.isInteger(note.cueIndex))return {...note,cueIndices:[note.cueIndex]};
      const keys=arr(note.match).map(x=>String(x).toLowerCase());
      if(!keys.length)return {...note,cueIndices:[]};
      const found=[];
      for(let i=0;i<rows.length;i++){
        for(let len=1;len<=3&&i+len<=rows.length;len++){
          if(len>1&&rows[i+len-1].start-rows[i+len-2].end>1.5)break;
          const t=tokens(rows.slice(i,i+len).map(x=>x.en).join(' '));
          if(keys.every(k=>t.has(k))){found.push({i,len});break;}
        }
      }
      if(!found.length)return {...note,cueIndices:[]};
      const min=Math.min(...found.map(x=>x.len)), best=found.filter(x=>x.len===min);
      if(best.length!==1)return {...note,cueIndices:[]};
      return {...note,cueIndices:Array.from({length:min},(_,j)=>best[0].i+j)};
    });
  }
  function matchLessonWord(word, text){
    const exact=norm(word), line=' '+norm(text)+' ';
    if(!exact)return false;
    if(line.includes(' '+exact+' '))return true;
    const variants={found:['founded'],unite:['united'],official:['officials'],seize:['seized'],relative:['relatives'],sigh:['sighed'],approach:['approached'],vanish:['vanished'],gasp:['gasped'],spell:['spells'],master:['mastered'],heal:['healed'],crop:['crops'],conjure:['conjured'],follower:['followers'],turban:['turbans'],tend:['tending'],whisper:['whispered'],spot:['spotted'],'take advantage of':['took advantage of'],'seize power':['seized power'],'sweep across':['swept across'],'be destined for':['was destined for'],"jump to one's feet":['jumped to his feet'],"clear one's mind":['clear his mind'],'be filled with':['is filled with'],'roll in':['rolled in'],"turn one's back on":['turned his back on'],'focus on':['focused on'],'turn into':['turned his followers into'],"under someone's command":["under zhang jue's command"],'ring out':['rang out'],'pick up':['picked up'],'rely on':['relying on'],'be about to':['was about to']};
    return (variants[exact]||[]).some(x=>line.includes(' '+x+' '));
  }
  function renderNotePreview(root,m){
    root.append(el('p','vs-muted','视频字幕尚未读取；以下为已编写的语法教学条目，尚未核验原句时间轴。'));
    for(const note of arr(m.sentenceAnalysis)){const card=el('section','vs-study-card');card.append(el('h3','',note.title||'语法'),el('p','',note.explanationZh||''));if(note.example)card.append(el('p','dict-example','原创例句：'+note.example));root.append(card);}
  }

  function wordInventory(m=mat()){
    const map=new Map();
    for(const [i,r] of state.rows.entries())for(const w of lex(r.en)){if(!map.has(w))map.set(w,{word:w,count:0,cueIndex:i,example:r.en,exampleZh:r.zh});map.get(w).count++;}
    for(const w of [...arr(m.vocabulary),...arr(m.phrases).map(p=>({...p,word:p.phrase||p.word,isPhrase:true}))]){
      const key=norm(w.word||w.phrase);if(!key)continue;
      const old=map.get(key)||{word:w.word||w.phrase,count:0};
      let found=state.rows.findIndex(r=>matchLessonWord(w.word||w.phrase,r.en));
      if(Number.isInteger(w.cueIndex)&&state.rows[w.cueIndex]&&matchLessonWord(w.word||w.phrase,state.rows[w.cueIndex].en))found=w.cueIndex;
      map.set(key,{...old,...w,word:w.word||w.phrase,cefr:levelOf(w),featured:w.featured!==false,meaningZh:w.meaningZh||w.meaning||'',cueIndex:found>=0?found:undefined,example:w.example||state.rows[found]?.en||old.example,exampleZh:w.exampleZh||(w.example?undefined:state.rows[found]?.zh||old.exampleZh)});
    }
    return [...map.values()];
  }
  function saveMastery(word,value){const data=readLocal('sf-video-study-mastery',{});data[norm(word)]=value;writeLocal('sf-video-study-mastery',data)}
  function levelLabel(x){return levelOf(x)?levelOf(x)+(String(x.cefrSource||'').includes('估计')?'·建议':''):'未定级'}
  function showDialog(title){const d=$('dictionaryDialog');$('dictionaryTitle').textContent=title;$('dictionaryBody').replaceChildren();if(!d.open)d.showModal();return $('dictionaryBody')}
  function showDefinition(parent,w){
    const p=el('p','dict-meta',[w.phonetic,w.partOfSpeech,levelLabel(w)].filter(Boolean).join(' · '));parent.append(p);
    const pronounce=el('div','dict-actions');pronounce.append(act('美式发音',()=>speak(w.word)),act('英式发音',()=>speak(w.word,'en-GB')),act('收藏',()=>saveWord(w.word)));parent.append(pronounce);
    if(w.meaningZh||w.meaning)parent.append(el('p','dict-zh',w.meaningZh||w.meaning));
    if(w.definitionEn)parent.append(el('p','dict-definition',w.definitionEn));
    if(w.example){parent.append(el('p','dict-example',(w.exampleType?'原创例句：':'')+w.example));if(w.exampleZh)parent.append(el('p','dict-zh',w.exampleZh));}
    if(Number.isInteger(w.cueIndex))parent.append(act('播放视频例句',()=>{$('dictionaryDialog').close();playSentence(w.cueIndex);}));
  }
  async function lookupWord(word){
    const local=wordInventory().find(x=>norm(x.word)===norm(word))||{word};
    const root=showDialog(word);showDefinition(root,local);
    const status=el('p','dict-meta','正在查询英文词典…');root.append(status);
    const token=Symbol();state.lookupToken=token;
    try{const res=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word.toLowerCase()),{signal:AbortSignal.timeout(9000)});if(!res.ok)throw Error('未查到词条');const entries=await res.json();if(state.lookupToken!==token)return;status.remove();const seen=new Set();
      for(const entry of arr(entries)){if(entry.phonetic&&!local.phonetic)root.append(el('p','dict-meta',entry.phonetic));for(const m of arr(entry.meanings)){const section=el('section','dict-sense');section.append(el('h4','',m.partOfSpeech||'Definition'));for(const d of arr(m.definitions)){if(!d.definition||seen.has(d.definition))continue;seen.add(d.definition);section.append(el('p','dict-definition',d.definition));if(d.example)section.append(el('p','dict-example',d.example));if(seen.size>=12)break;}root.append(section);if(seen.size>=12)break;}if(seen.size>=12)break;}
      if(!seen.size)root.append(el('p','dict-meta','英文词典暂无释义。'));
      root.append(el('p','dict-meta','英文释义：Free Dictionary API；发音为浏览器语音合成。'));
    }catch{if(state.lookupToken===token)status.textContent='英文词典暂不可用或未收录该词；已有课程资料仍可使用。';}
  }
  function grammarHints(text){
    const out=[];
    if(/\b(?:can|could|may|might|must|should|would|will)\s+(?:not\s+)?[a-z]+\b/i.test(text))out.push('句中可能含情态动词结构，注意情态动词后的动词原形和语境中的语气。');
    if(/\b(?:going to)\s+[a-z]+\b/i.test(text))out.push('留意 going to 后的成分，结合上下文判断是否表示计划或即将发生的动作。');
    if(/\b(?:if|unless)\b/i.test(text))out.push('留意 if / unless 引导的结构，判断条件与结果之间的关系。');
    if(/\b(?:because|although|though)\b/i.test(text))out.push('留意连接词前后的逻辑关系，例如原因或让步。');
    if(/\b(?:who|which|that)\b/i.test(text))out.push('留意 who / which / that 的作用，结合上下文判断是否引导从句。');
    return out;
  }
  function renderUsage(m=mat()){
    const root=$('usageList');root.replaceChildren();
    if(!state.rows.length){renderNotePreview(root,m);return;}
    if(!Number.isInteger(state.usageIndex)||!state.rows[state.usageIndex])state.usageIndex=Math.max(0,state.active);
    const nav=el('div','vs-tools');const select=el('select','vs-select');select.setAttribute('aria-label','选择分析句子');
    state.rows.forEach((r,i)=>{const option=el('option','',String(i+1)+' · '+r.en.slice(0,70));option.value=String(i);select.append(option);});select.value=String(state.usageIndex);select.onchange=()=>{state.usageIndex=Number(select.value);renderUsage(m);};nav.append(act('上一句',()=>{state.usageIndex=Math.max(0,state.usageIndex-1);renderUsage(m)}),select,act('下一句',()=>{state.usageIndex=Math.min(state.rows.length-1,state.usageIndex+1);renderUsage(m)}));root.append(nav);
    const i=state.usageIndex,r=state.rows[i], head=el('section','vs-study-card');head.append(el('div','dict-meta',clock(r.start)+' · Sentence '+(i+1)),el('p','vs-sentence',r.en));if(r.zh)head.append(el('p','dict-zh',r.zh));head.append(act('听原句',()=>playSentence(i)),act('收藏句子',()=>saveSentence(i)));root.append(head);
    const matched=matchNotes(state.rows,m.sentenceAnalysis), analyses=matched.filter(x=>x.cueIndices.includes(i)), groups=arr(m.grammar).filter(x=>Number(x.cueIndex)===i), phrases=arr(m.phrases).filter(x=>Number(x.cueIndex)===i||matchLessonWord(x.phrase||x.word,r.en));root.append(el('p','vs-muted','语法条目定位：'+matched.filter(x=>x.cueIndices.length).length+' / '+matched.length+'（关键词匹配，待实播校验）'));
    const gram=el('section','vs-study-card');gram.append(el('h3','','Grammar · 逐句语法'));
    for(const a of analyses){if(a.title)gram.append(el('h4','',a.title));if(a.structure)gram.append(el('p','',a.structure));if(a.explanationZh)gram.append(el('p','',a.explanationZh));for(const p of arr(a.points))gram.append(el('p','',typeof p==='string'?p:[p.title,p.explanationZh].filter(Boolean).join('：')));if(a.example)gram.append(el('p','dict-example','原创例句：'+a.example));}
    for(const g of groups)gram.append(el('h4','',g.title||'语法'),el('p','',g.explanationZh||g.explanation||'')); 
    if(!analyses.length&&!groups.length){gram.append(el('p','vs-muted','本句尚无人工校对的语法分析。'));for(const h of grammarHints(r.en))gram.append(el('p','vs-hint','自动学习提示（待校对）：'+h));}
    root.append(gram);
    const ph=el('section','vs-study-card');ph.append(el('h3','','Phrases · 短语与搭配'));if(!phrases.length)ph.append(el('p','vs-muted','本句暂无已整理的短语。'));for(const p of phrases){ph.append(act(p.phrase||p.word,()=>lookupWord(p.phrase||p.word)),el('p','',p.meaningZh||p.meaning||''));if(p.example)ph.append(el('p','dict-example',p.example));}root.append(ph);
    const ws=el('section','vs-study-card');ws.append(el('h3','','Vocabulary · 句中词汇'));for(const w of [...new Set(lex(r.en))])ws.append(act(w,()=>lookupWord(w)));root.append(ws);
  }
  function renderMaterials(m=mat()){
    const words=wordInventory(m), wl=$('wordsList');wl.replaceChildren();
    const tools=el('div','vs-tools');const search=el('input','vs-select');search.type='search';search.placeholder='搜索单词 / 短语';
    const filter=el('select','vs-select');for(const [v,t] of [['','全部等级'],...levels.map(x=>[x,x]),['unknown','未定级']]){const op=el('option','',t);op.value=v;filter.append(op);}
    const category=el('select','vs-select');for(const [v,t] of [['all','全部词汇'],['featured','重点词汇'],['phrases','短语'],['saved','已收藏'],['learning','学习中'],['known','已掌握']]){const op=el('option','',t);op.value=v;category.append(op);}
    const sort=el('select','vs-select');for(const [v,t] of [['appearance','出现顺序'],['az','A–Z'],['level','难度'],['freq','出现频率']]){const op=el('option','',t);op.value=v;sort.append(op);}tools.append(search,filter,category,sort);wl.append(tools);
    const count=el('p','vs-muted'), list=el('div','vs-word-list');wl.append(count,list);
    const draw=()=>{list.replaceChildren();const saved=readLocal('sf-video-study-words',[]).map(norm), mastery=readLocal('sf-video-study-mastery',{}), q=norm(search.value), f=filter.value;
      const matches=words.filter(w=>(!q||norm(w.word).includes(q)||String(w.meaningZh||'').includes(search.value.trim()))&&(!f||(f==='unknown'?!levelOf(w):levelOf(w)===f))&&(category.value==='all'||(category.value==='featured'&&w.featured)||(category.value==='phrases'&&(w.isPhrase||norm(w.word).includes(' ')))||(category.value==='saved'&&saved.includes(norm(w.word)))||mastery[norm(w.word)]===category.value));
      matches.sort((a,b)=>sort.value==='az'?a.word.localeCompare(b.word):sort.value==='freq'?b.count-a.count:sort.value==='level'?(levels.indexOf(levelOf(a))+7)%7-(levels.indexOf(levelOf(b))+7)%7:(a.cueIndex??1e9)-(b.cueIndex??1e9));
      count.textContent=matches.length+' / '+words.length+' 项 · 等级仅显示已提供的标注';
      if(!matches.length)list.append(el('p','vs-muted','暂无符合条件的词汇。'));
      for(const w of matches){const card=el('article','vs-study-card word-entry'), row=el('div','vs-word-title');row.append(act(w.word,()=>lookupWord(w.word),'vs-word-name'),el('span','vs-level',levelLabel(w)),act('🔊',()=>speak(w.word)),act(saved.includes(norm(w.word))?'已收藏':'收藏',()=>{saveWord(w.word);draw()}));card.append(row,el('div','dict-meta',[w.phonetic,w.partOfSpeech,w.count?'出现 '+w.count+' 次':''].filter(Boolean).join(' · ')));if(w.meaningZh||w.definitionEn)card.append(el('p','',w.meaningZh||w.definitionEn));else card.append(el('p','vs-muted','点击词条查询英文词典。'));
        if(w.example)card.append(el('p','dict-example',(w.exampleType?'原创例句：':'')+w.example));const actions=el('div','dict-actions');if(Number.isInteger(w.cueIndex))actions.append(act('定位原句',()=>playSentence(w.cueIndex)));for(const [v,t] of [['learning','学习中'],['known','已掌握']]){const b=act(t,()=>{saveMastery(w.word,v);draw()});b.setAttribute('aria-pressed',String(mastery[norm(w.word)]===v));actions.append(b);}card.append(actions);list.append(card);}
    };
    search.oninput=draw;filter.onchange=draw;category.onchange=draw;sort.onchange=draw;draw();renderUsage(m);
  }
  function playSentence(i){if(!state.rows[i]||!canControlVideo()){toast('当前视频尚未就绪或不支持逐句播放。');return false;}state.loop=false;$('loopLine').setAttribute('aria-pressed','false');jump(i);state.stopAt=state.rows[i].end;return true;}
  function normalizeQuiz(q){
    const options=arr(q.options).map(x=>typeof x==='string'?x:String(x?.text||x?.label||''));const answer=Number.isInteger(q.answerIndex)?q.answerIndex:arr(q.options).findIndex(x=>x?.key===q.answer);
    return {...q,question:q.question||q.prompt||'',options,answerIndex:answer};
  }
  function renderQuiz(quiz=mat().quiz){
    const root=$('quizContent');root.replaceChildren();const toolbar=el('div','vs-tools');for(const [key,label] of [['quiz','课程测验'],['dictation','逐句听写'],['listening','听力填空'],['review','错题记录']]){const b=act(label,()=>{state.testType=key;renderQuiz(quiz)});b.setAttribute('aria-pressed',String((state.testType||'quiz')===key));toolbar.append(b);}root.append(toolbar);
    const type=state.testType||'quiz', key='sf-video-study-results', previous=()=>readLocal(key,{})[lessonKey()]||[];
    const save=(entry)=>{const all=readLocal(key,{});all[lessonKey()]=[entry,...(all[lessonKey()]||[])].slice(0,100);writeLocal(key,all)};
    if(type==='review'){const list=previous();if(!list.length)root.append(el('p','vs-muted','本设备暂无测验记录。'));for(const a of list){const c=el('section','vs-study-card');c.append(el('h3','',a.type+' · '+a.score+'/'+a.total),el('p','dict-meta',a.date));for(const w of arr(a.wrong))c.append(el('p','',w));root.append(c);}return;}
    if(type==='dictation'||type==='listening'){
      const candidates=state.rows.map((r,i)=>({r,i})).filter(x=>lex(x.r.en).length>=3);
      if(!candidates.length){root.append(el('p','vs-muted','载入英文字幕后可生成练习。'));return;}
      const n=Math.min(Math.max(0,state.testIndex||0),candidates.length-1), item=candidates[n], words=lex(item.r.en), gap=words.reduce((best,w,i)=>w.length>words[best].length?i:best,0);
      const expected=type==='dictation'?item.r.en:words[gap];const prompt=type==='dictation'?'听原句，输入完整英文句子。':words.map((w,i)=>i===gap?'_____':w).join(' ');
      root.append(el('p','dict-meta','第 '+(n+1)+' / '+candidates.length+' 句 · 根据原字幕生成'),act('▶ 播放原句',()=>playSentence(item.i)),el('p','vs-sentence',prompt));const input=el('textarea','vs-answer');input.rows=2;input.placeholder='输入听到的英文';input.setAttribute('aria-label','听写答案');root.append(input);
      const result=el('p','quiz-result');const submit=act('检查答案',()=>{if(!norm(input.value))return toast('请输入答案');const ok=norm(input.value)===norm(expected);result.textContent=(ok?'正确':'再练习一次')+' · 原文：'+expected;save({type:type==='dictation'?'听写':'听力填空',score:Number(ok),total:1,wrong:ok?[]:['你的答案：'+input.value+'；正确答案：'+expected],date:new Date().toLocaleString()});submit.disabled=true;});root.append(submit,act('上一题',()=>{state.testIndex=Math.max(0,n-1);renderQuiz(quiz)}),act('下一题',()=>{state.testIndex=Math.min(candidates.length-1,n+1);renderQuiz(quiz)}),result);return;
    }
    const questions=arr(quiz?.questions).map(normalizeQuiz).filter(q=>q.question&&q.options.length>=2&&q.answerIndex>=0&&q.answerIndex<q.options.length);
    if(!questions.length){root.append(el('p','vs-muted','尚无审核后的课程理解题，可先完成逐句听写或听力填空。'));return;}
    const sections=[];questions.forEach((q,i)=>{const c=el('section','quiz-question');c.append(el('strong','',String(i+1)+'. '+q.question));if(Number.isInteger(q.cueIndex))c.append(act('听题目对应原句',()=>playSentence(q.cueIndex)));q.options.forEach((opt,j)=>{const label=el('label','quiz-option'),radio=el('input');radio.type='radio';radio.name='quiz-'+i;radio.value=String(j);label.append(radio,el('span','',opt));c.append(label)});const feedback=el('p','vs-feedback');feedback.hidden=true;c.append(feedback);root.append(c);sections.push(feedback);});
    const result=el('p','quiz-result'),submit=act('提交测验',()=>{const choices=questions.map((q,i)=>root.querySelector('input[name="quiz-'+i+'"]:checked'));if(choices.some(x=>!x))return toast('请完成全部题目');let score=0;const wrong=[];questions.forEach((q,i)=>{const ok=Number(choices[i].value)===q.answerIndex;score+=Number(ok);const text=(ok?'正确':'正确答案：'+q.options[q.answerIndex])+(q.explanation?' · '+q.explanation:'');sections[i].hidden=false;sections[i].textContent=text;if(!ok)wrong.push(q.question+'：'+text);});result.textContent='得分 '+score+'/'+questions.length;save({type:'课程测验',score,total:questions.length,wrong,date:new Date().toLocaleString()});submit.disabled=true;root.querySelectorAll('input[type=radio]').forEach(x=>x.disabled=true);});root.append(submit,act('重新测试',()=>renderQuiz(quiz)),result);
  }

  function setMode(mode){state.mode=mode;state.stopAt=null;if(canControlVideo())video.pause();state.loop=false;$('loopLine').setAttribute('aria-pressed','false');updateCaption();document.querySelectorAll('[data-mode]').forEach(b=>{const active=b.dataset.mode===mode;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});$('learningPanel').hidden=mode!=='learning';$('shadowingPanel').hidden=mode!=='shadowing';$('testPanel').hidden=mode!=='test';$('panelKicker').textContent=mode==='learning'?'VIDEO LEARNING':mode==='shadowing'?'SHADOWING':'TEST';$('panelTitle').textContent=mode==='learning'?'字幕精听':mode==='shadowing'?'跟读训练':'学习测试';$('panelCount').textContent=mode==='learning'?state.rows.length+' 句':mode==='shadowing'?state.rows.length+' 句':'课程练习';}
  function setPanel(name){state.panel=name;if(name==='usage'){state.usageIndex=state.active>=0?state.active:state.usageIndex;renderUsage();}document.querySelectorAll('[data-panel]').forEach(b=>b.classList.toggle('active',b.dataset.panel===name));$('subtitlesView').hidden=name!=='subtitles';$('usageView').hidden=name!=='usage';$('wordsView').hidden=name!=='words';$('panelTitle').textContent=name==='subtitles'?'字幕精听':name==='usage'?'短语与语法':'本课词汇';}
  function setCaption(mode){state.caption=mode;document.querySelectorAll('[data-caption]').forEach(b=>b.classList.toggle('active',b.dataset.caption===mode));renderSubtitles();updateCaption();}
  function loadSubtitleFile(file,language){if(!file)return;const reader=new FileReader();reader.onload=()=>{const parsed=parseSubs(reader.result);if(language==='en')state.en=parsed;else state.zh=parsed;state.active=-1;pairRows();renderMaterials();renderQuiz();toast((language==='en'?'英文':'中文')+'字幕已导入：'+parsed.length+' 条');};reader.onerror=()=>toast('字幕文件读取失败');reader.readAsText(file,'utf-8');}
  function saveWord(word){const key='sf-video-study-words';const list=readLocal(key,[]);if(!list.map(norm).includes(norm(word)))list.push(word);if(writeLocal(key,list))toast('已收藏单词：'+word);}
  function saveSentence(i){const key='sf-video-study-sentences';const list=readLocal(key,[]);const row=state.rows[i];if(row&&!list.some(x=>x.en===row.en&&x.lessonId===lessonKey())){list.push({...row,lessonId:lessonKey()});if(writeLocal(key,list))toast('已收藏句子');}}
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
    const base='/data/three-kingdoms/',code='C0013397', packPath='/assets/video-study/courses/three-kingdoms/'+code+'.json';
    let pack;
    try{pack=await get(packPath);}catch(error){toast('第一集教学资源读取失败：'+error.message);return;}
    let lesson={...pack};
    try{
      const episodes=await get(base+'episodes.json');
      const ep=episodes.find(e=>e.sourceContentId===code&&e.status==='published'&&!e.legacyDuplicateOf);
      if(!ep)throw Error('R2 未找到已发布的 '+code);
      const n=Number(ep.episodeId),v=ep.video||{};
      const custom=await get('/data/video-study/three-kingdoms/'+code+'.json').catch(()=>({}));
      lesson={...pack,...custom,id:pack.id,episode:ep.officialEpisodeNumber||n,courseCode:code,hlsUrl:custom.hlsUrl||v.hlsUrl||'',videoUrl:custom.videoUrl||v.mp4Url||v.directUrl||'',embedUrl:custom.embedUrl||v.embedUrl||'',subtitleUrl:custom.subtitleUrl||v.subtitleUrl||base+'subtitles/'+String(n).padStart(3,'0')+'.vtt',chineseSubtitleUrl:custom.chineseSubtitleUrl||ep.subtitleTracks?.englishChinese||'',materials:{...pack.materials,...(custom.materials||{})}};
      await applyLesson(lesson);
      $('courseState').textContent=state.rows.length?'第一集 · 资源审核':'第一集 · 字幕待接入';
      $('courseState').title='已加载独立教学包；原课程只读；中文及定位以实际资源为准';
      if(!state.zh.length)toast('本课未读取到中文时间轴；英文资料和教学内容仍可预览。');
      if(!lesson.hlsUrl&&!lesson.videoUrl&&!lesson.embedUrl)$('videoEmpty').querySelector('strong').textContent='视频源待接入';
    }catch(error){
      await applyLesson(pack);
      $('courseState').textContent='第一集 · 教学包预览';
      $('videoEmpty').querySelector('strong').textContent='R2 视频暂未读取';
      toast('教学包已载入；原视频资源未读取：'+error.message);
    }
  }
  async function init(){
    wire();$('dictionaryClose').onclick=()=>$('dictionaryDialog').close();$('dictionaryDialog').addEventListener('close',()=>{state.lookupToken=null});const params=new URLSearchParams(location.search);const lesson=params.get('lesson');if(lesson){$('lessonConfigInput').value=lesson;await loadLesson(lesson);}
    const saved=params.get('video');if(saved){$('videoUrlInput').value=saved;loadSource(saved);}else if(!lesson){await readDemo();}if(!state.rows.length){renderMaterials();renderQuiz();}
  }
  document.addEventListener('DOMContentLoaded',init);
})();