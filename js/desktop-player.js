/* Shared desktop cinema controls for movies and animation stories. */
window.SFDesktopPlayer = {
  toggleListening(player,button){
    if(!player||player.tagName!=='VIDEO')return false;
    const enabled=player.classList.toggle('sf-listening');
    if(button){button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'看视频':'熏听';button.title=enabled?'退出熏听，恢复视频':'熏听：仅听声音';button.setAttribute('aria-label',button.title);}
    return enabled;
  },
  enableBrowserPlayback(player,stage) {
    const raw=player.dataset.castUrl||player.dataset.hlsSrc||player.currentSrc||player.src;
    let source;try{source=new URL(raw,location.href);}catch{return false;}
    if(source.protocol!=='https:'||source.username||source.password||!/\.(m3u8|mp4)$/i.test(source.pathname))return false;
    const nativeHls=!!player.canPlayType('application/vnd.apple.mpegurl');
    const direct=/\.mp4$/i.test(source.pathname)||nativeHls;
    const seconds=Number(player.currentTime)||0;
    player.dataset.browserControls='true';player.controls=true;player.setAttribute('controls','');
    player.disableRemotePlayback=false;player.removeAttribute('disableremoteplayback');
    player.controlsList?.remove('noremoteplayback');
    player.setAttribute('x-webkit-airplay','allow');
    stage.classList.add('sf-browser-native-mode');
    // A browser's cast integration needs the original URL, not an MSE blob.
    // Keep HLS.js when the browser cannot decode HLS itself.
    if(direct){
      player.pause();if(window.MovieClassroom?.hls===player._hls)window.MovieClassroom.hls=null;player._disposeHls?.();
      player._hls?.destroy();player._hls=null;
      player.src=source.href;
      player.addEventListener('loadedmetadata',()=>{if(seconds>0&&Number.isFinite(player.duration)&&seconds<player.duration)player.currentTime=seconds;},{once:true});
      player.play()?.catch(()=>{});
    }
    return true;
  },
  attach({stage, player, showControls, hideControlsLater, lesson}) {
    if (stage.querySelector('.sf-desktop-player-controls')) return;
    const panel = stage.closest('.direct-video-panel');
    if (!panel) return;
    const legacyToolbar = panel.querySelector(':scope > .sf-lesson-toolbar');
    if (legacyToolbar) {
      legacyToolbar.hidden = true;
      legacyToolbar.style.setProperty('display', 'none', 'important');
      legacyToolbar.setAttribute('aria-hidden', 'true');
    }
    const isMovie=panel.classList.contains('sf-movie-lesson-player');
    const desktop=window.matchMedia('(min-width:901px) and (pointer:fine)');
    if(!isMovie){panel.classList.add('sf-desktop-story-player');stage.classList.add('sf-desktop-story-player');}
    const svg = body => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    const icons = {
      play: svg('<path fill="currentColor" stroke="none" d="m7 4 14 8-14 8z"/>'),
      pause: svg('<path stroke-width="5" d="M8 5v14M16 5v14"/>'),
      back: svg('<path d="M4 9a8 8 0 1 1 0 7M4 4v5h5"/><text x="8" y="16" fill="currentColor" stroke="none" font-size="8">10</text>'),
      forward: svg('<path d="M20 9a8 8 0 1 0 0 7M20 4v5h-5"/><text x="8" y="16" fill="currentColor" stroke="none" font-size="8">10</text>'),
      volume: svg('<path d="M4 9h4l5-4v14l-5-4H4zM17 8a6 6 0 0 1 0 8M20 5a10 10 0 0 1 0 14"/>'),
      muted: svg('<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6"/>'),
      prev: svg('<path d="M5 5v14M19 5 7 12l12 7z"/>'),
      next: svg('<path d="M19 5v14M5 5l12 7-12 7z"/>'),
      quiz: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="m8 9 1 1 2-2M13 9h3m-8 6 1 1 2-2m2 1h3"/>'),
      captions: svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M10 9H6v6h4m8-6h-4v6h4"/>'),
      settings: svg('<path d="m10 3-.6 2.2-2 .9-2-.7L3.5 9l1.6 1.5v3L3.5 15l1.9 3.6 2-.7 2 .9L10 21h4l.6-2.2 2-.9 2 .7 1.9-3.6-1.6-1.5v-3L20.5 9l-1.9-3.6-2 .7-2-.9L14 3z"/><circle cx="12" cy="12" r="3"/>'),
      cast: svg('<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 12a6 6 0 0 1 6 6M3 15a3 3 0 0 1 3 3M3 18h.01"/>'),
      fullscreen: svg('<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>')
    };
    const button = (action, label, icon) => `<button type="button" data-desktop-act="${action}" title="${label}" aria-label="${label}">${icons[icon || action]}</button>`;
    const bar = document.createElement('div');
    bar.className = 'sf-desktop-player-controls';
    bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '视频播放控制');
    bar.innerHTML = `${button('play','播放','play')}${button('back','后退 10 秒')}${button('forward','前进 10 秒')}<div class="sf-desktop-volume">${button('volume','静音','volume')}<input aria-label="音量" type="range" min="0" max="1" step=".05" value="1"></div><output class="sf-desktop-clock">0:00 / 0:00</output><span class="sf-desktop-control-spacer"></span>${button('prev','上一集')}${button('next','下一集')}<button type="button" data-desktop-act="speed" title="播放速度" aria-label="播放速度">1x</button>${button('quiz','本集测验')}${button('captions','显示或隐藏字幕')}${button('settings','字幕设置')}${button('fullscreen','全屏')}`;
    stage.appendChild(bar);
    const listen=document.createElement('button');listen.type='button';listen.className='sf-listening-toggle';listen.textContent='熏听';listen.title='熏听：仅听声音';listen.setAttribute('aria-pressed','false');listen.setAttribute('aria-label',listen.title);
    bar.insertBefore(listen,bar.querySelector('[data-desktop-act="fullscreen"]'));
    listen.onclick=()=>{this.toggleListening(player,listen);showControls();hideControlsLater();};
    const nativeCast=!!window.YQXYYAndroidApp?.supportsDlna?.();
    const remoteCast=!!player.remote?.prompt||typeof player.webkitShowPlaybackTargetPicker==='function';
    if(nativeCast||remoteCast){
      const source=()=>{try{const raw=player.dataset.castUrl||player.dataset.hlsSrc||player.currentSrc||player.src;const url=new URL(raw,location.href);return url.protocol==='https:'&&!url.username&&!url.password&&/\.(m3u8|mp4)$/i.test(url.pathname)?url.href:'';}catch{return '';}};
      const control=document.createElement('button');control.type='button';control.className='sf-cast-trigger';control.title='投屏';control.setAttribute('aria-label','投屏');control.innerHTML=icons.cast;
      bar.insertBefore(control,bar.querySelector('[data-desktop-act="fullscreen"]'));
      control.onclick=()=>{
        if(nativeCast){
          const url=source();if(!url){window.alert('当前视频没有可投屏的网络直链。');return;}
          const link=document.createElement('a');link.href='yqxyy-app://cast/video?url='+encodeURIComponent(url)+'&seconds='+Math.max(0,Math.floor(player.currentTime||0));link.click();
        }else if(typeof player.webkitShowPlaybackTargetPicker==='function')player.webkitShowPlaybackTargetPicker();
        else{player.disableRemotePlayback=false;player.removeAttribute('disableRemotePlayback');player.remote.prompt().catch(error=>{if(error.name!=='NotAllowedError'&&error.name!=='AbortError')window.alert('浏览器或当前视频不支持投屏，请使用系统投屏。');});}
      };
      if(nativeCast){const onCast=e=>{if(player.isConnected&&source()===e.detail)player.pause();};window.addEventListener('sf-dlna-started',onCast);const observer=new MutationObserver(()=>{if(!player.isConnected){window.removeEventListener('sf-dlna-started',onCast);observer.disconnect();}});observer.observe(document.body,{childList:true,subtree:true});}
    }
    const mobileBrowser=!desktop.matches&&!nativeCast&&!/YQXYYAndroid\//i.test(navigator.userAgent);
    if(mobileBrowser){
      const control=document.createElement('button');control.type='button';control.className='sf-browser-playback-trigger';
      control.title='浏览器播放器 / 投屏';control.setAttribute('aria-label',control.title);control.textContent='原生';
      bar.insertBefore(control,bar.querySelector('[data-desktop-act="fullscreen"]'));
      control.onclick=()=>{if(!this.enableBrowserPlayback(player,stage))window.alert('当前线路没有可由浏览器接管的视频地址，请先选择直链播放。');};
    }
    const progress = document.createElement('div');
    progress.className = 'sf-desktop-seek';
    progress.innerHTML = '<input type="range" min="0" max="1000" step="1" value="0" aria-label="视频播放进度">';
    stage.appendChild(progress);
    const seek = progress.querySelector('input');
    const get = action => bar.querySelector(`[data-desktop-act="${action}"]`);
    const proxy = action => panel.querySelector(`.sf-lesson-toolbar [data-act="${action}"]`);
    const app=typeof App==='undefined'?null:App;
    const episodes=app?.cache?.[`data/${lesson?.seriesId}/episodes.json`]||[];
    const index=episodes.findIndex(episode=>Number(episode.episodeId)===Number(lesson?.ep?.episodeId));
    const neighbor=action=>index>=0?episodes[index+(action==='prev'?-1:1)]:null;
    const ownNativeControls=()=>{if(player.dataset.browserControls==='true'){player.controls=true;return;}player.controls=false;player.removeAttribute('controls');};
    ownNativeControls();
    player.addEventListener('pause',ownNativeControls);
    const time = value => {
      const seconds = Math.max(0, Math.floor(value || 0)), minutes = Math.floor(seconds / 60);
      return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}` : `${minutes}:${String(seconds % 60).padStart(2,'0')}`;
    };
    const bounds = () => ({start: Number(player.dataset.clipStart) || 0, end: Number(player.dataset.clipEnd) || player.duration});
    const refresh = () => {
      get('play').innerHTML = icons[player.paused ? 'play' : 'pause'];
      get('play').setAttribute('aria-label', player.paused ? '播放' : '暂停');
      get('volume').innerHTML = icons[player.muted || !player.volume ? 'muted' : 'volume'];
      get('volume').setAttribute('aria-label', player.muted ? '取消静音' : '静音');
      bar.querySelector('input').value = player.muted ? 0 : player.volume;
      get('speed').textContent = player.playbackRate + 'x';
      const {start,end} = bounds();
      bar.querySelector('output').textContent = `${time(player.currentTime-start)} / ${time(Number.isFinite(end)?end-start:0)}`;
      for(const action of ['prev','next'])get(action).disabled = panel._sfMovieNav ? !panel._sfMovieNav[action] : (proxy(action)?proxy(action).disabled:!neighbor(action));
      get('quiz').hidden=!isMovie&&!lesson?.ep?.modules?.quiz;
      get('captions').setAttribute('aria-pressed', String(stage.querySelector('.video-caption')?.dataset.subtitleVisible !== 'false'));
      const duration=Number.isFinite(end)?Math.max(0,end-start):0;
      seek.disabled=!duration;
      if(duration&&!seek.matches(':active'))seek.value=String(Math.max(0,Math.min(1000,(player.currentTime-start)/duration*1000)));
      seek.style.setProperty('--seek-progress', `${Number(seek.value)/10}%`);
    };
    get('play').onclick = () => player.paused ? player.play().catch(()=>{}) : player.pause();
    for(const [action,delta] of [['back',-10],['forward',10]])get(action).onclick = () => {
      const {start,end} = bounds();
      player.currentTime = Math.max(start,Math.min(Number.isFinite(end)?end:Infinity,player.currentTime+delta)); refresh();
    };
    get('volume').onclick = () => {player.muted=!player.muted;refresh();};
    bar.querySelector('input').oninput = event => {player.volume=Number(event.target.value);player.muted=!player.volume;refresh();};
    seek.oninput = () => {const {start,end}=bounds();if(Number.isFinite(end)&&end>start)player.currentTime=start+(end-start)*Number(seek.value)/1000;refresh();showControls();};
    progress.addEventListener('pointermove',()=>{showControls();hideControlsLater();});
    progress.addEventListener('focusin',showControls);
    seek.addEventListener('pointerup',()=>{seek.blur();hideControlsLater();});
    seek.addEventListener('focusout',hideControlsLater);
    for(const action of ['prev','next','speed','quiz','fullscreen'])get(action).onclick = () => {
      if(panel._sfMovieNav&&['prev','next'].includes(action)){
        panel._sfMovieNav[action]?.();return;
      }
      const target=proxy(action);
      if(target){target.click();return;}
      if(action==='fullscreen'){stage.querySelector('.video-fullscreen-trigger')?.click();return;}
      if(action==='speed'){const speeds=[1,1.25,1.5,2,.75],index=speeds.indexOf(player.playbackRate);player.playbackRate=speeds[(index+1)%speeds.length];refresh();return;}
      if(action==='quiz'){player.pause();app?.openLearningModal('quiz',lesson.seriesId,lesson.ep.episodeId);return;}
      const episode=neighbor(action);
      if(episode){player.pause();location.hash=`#/lesson/${lesson.seriesId}/${episode.episodeId}`;}
    };
    get('captions').onclick = () => stage.querySelector('.subtitle-toggle')?.click();
    get('settings').onclick = () => stage.querySelector('.subtitle-settings-trigger')?.click();
    bar.addEventListener('pointermove',()=>{showControls();hideControlsLater();});
    bar.addEventListener('pointerdown',showControls);
    bar.addEventListener('focusin',showControls);
    bar.addEventListener('focusout',hideControlsLater);
    bar.addEventListener('click',event=>{if(event.detail>0)event.target.closest('button')?.blur();refresh();hideControlsLater();});
    bar.querySelector('input').addEventListener('pointerup',event=>{event.target.blur();hideControlsLater();});
    for(const event of ['timeupdate','play','pause','loadedmetadata','ratechange','volumechange','sfcaptionchange'])player.addEventListener(event,refresh);
    refresh();
  }
};

// Plain, first-party HTML video fallbacks (no third-party iframe manipulation).
if(typeof document!=='undefined')document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-sf-listen]');if(!button)return;
  const host=button.closest('.direct-video-panel,.local-video-panel,.movie-watch-frame');
  const player=host?.querySelector('video');
  if(player&&!player.hidden)window.SFDesktopPlayer.toggleListening(player,button);
});
