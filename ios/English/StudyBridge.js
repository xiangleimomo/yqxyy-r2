// Installed only in the main frame of the iOS app. Watch stays usable without this enhancement.
(() => {
  'use strict';
  const channel = window.webkit?.messageHandlers?.study;
  if (window.top !== window || location.origin !== 'https://yqxxyy.netlify.app' || !channel || window.__iosStudy) return;
  window.__iosStudy = true;
  const supported = new Set([location.hostname, 'cdn.littlefox.com', 'cdn.littlefox.co.kr',
    'pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev']);
  const scope = () => window.SFCloud?.user?.id || 'guest';
  const read = key => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
  const store = (key, value) => { try { localStorage.setItem(key, String(value)); } catch {} };
  const absolute = (source, caption) => {
    if (typeof source !== 'string' || !source) return '';
    try {
      const u = new URL(source, location.href);
      if (u.protocol !== 'https:' || u.port || u.username || u.password || u.hash || !supported.has(u.hostname)) return '';
      if (u.origin === location.origin && !u.pathname.startsWith('/data/')) return '';
      if (caption && u.origin !== location.origin) return '';
      const suffix = caption ? /\.(vtt|srt)$/i : /\.(m3u8|mp4)$/i;
      return suffix.test(u.pathname) ? u.href : '';
    } catch { return ''; }
  };
  const collect = (items, caption = false) => [...new Set(items.map(v => absolute(v, caption)).filter(Boolean))];
  let current;
  function mount(video) {
    const panel = video.closest('.direct-video-panel');
    const { series, episode } = video.dataset;
    if (!panel || panel.querySelector('[data-ios-study]') || !/^[a-z\d_-]{1,128}$/i.test(series) ||
        !/^[1-9]\d{0,8}$/.test(episode) || series.startsWith('movie-') ||
        Number(video.dataset.clipEnd) > 0 || Number(video.dataset.clipStart) > 0 ||
        !absolute(video.dataset.hlsSrc)) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.iosStudy = '1';
    btn.className = 'btn';
    btn.style.cssText = 'margin:10px auto;display:flex;align-items:center;justify-content:center;min-height:44px;width:calc(100% - 24px);max-width:520px;border-radius:14px;background:#087c58;color:white;font-size:15px;font-weight:600';
    btn.textContent = '精听练习 · 逐句播放与跟读';
    panel.querySelector('.video-wrap')?.after(btn);
    btn.addEventListener('click', async () => {
      if (current || btn.disabled || typeof App === 'undefined') return;
      const owner = scope();
      const original = btn.textContent;
      btn.disabled = true;
      try {
        // Reuse the same approved lesson and its cached metadata, including historical episodes.
        const { series: info, episodes } = await App.loadSeries(series);
        const ep = episodes.find(x => Number(x.episodeId) === Number(episode));
        if (!video.isConnected || current || scope() !== owner || !ep || ep.status !== 'published' ||
            info.movieId || !ep.video || Number(ep.video.clipEnd) > 0 || Number(ep.video.clipStart) > 0 ||
            App.isGuestRestrictedLevel?.(info.level, series) || App.isGuestEpisodeLimit?.(series, Number(episode)) ||
            App.canAccessEpisode?.(series, Number(episode)) === false) throw Error();
        const v = ep.video;
        const sources = collect([v.hlsUrl, v.hls720Url, v.backupHlsUrl, v.mp4Url, v.directUrl]);
        if (!sources.length) throw Error();
        const selected = absolute(video.dataset.hlsSrc);
        if (sources.includes(selected)) sources.unshift(...sources.splice(sources.indexOf(selected), 1));
        const english = ep.subtitleTracks?.english || App.subtitleVttUrl?.({seriesId: series, episodeId: Number(episode), ep});
        const tracks = collect([ep.subtitleTracks?.englishChinese, english], true);
        const key = 'ios-watch-v1:' + owner + ':' + series + ':' + episode;
        const offsetKey = 'storyfox-subtitle-offset:' + series + ':' + episode;
        const offset = Math.max(-30, Math.min(30, read(offsetKey)));
        const position = Math.min(86400, Math.max(0, video.currentTime || read(key)));
        const id = crypto.randomUUID();
        const display = App.displayEpisodeNumber?.(ep) || episode;
        const data = { id, title: String(ep.title || ep.titleZh || 'Episode ' + display).slice(0, 175),
          series: (String(info.seriesTitleZh || info.seriesTitle || '动画故事').slice(0, 95) + ' · 第 ' + display + ' 集'),
          sources, tracks, position, offset };
        document.querySelectorAll('video,audio').forEach(el => el.pause());
        current = {id, owner, key, video, series, episode, btn, original, done: false};
        channel.postMessage(JSON.stringify(data));
        current.timer = setTimeout(() => { if (current?.id === id) release(true); }, 5000);
      } catch {
        if (current?.btn === btn) release(true);
        else showRetry(btn, original);
      }
    });
  }
  function showRetry(btn, original) {
    btn.textContent = '暂时无法进入精听，可用上方播放器';
    btn.disabled = false;
    setTimeout(() => { btn.textContent = original; }, 3000);
  }
  function release(failed) {
    const s = current;
    if (!s) return;
    clearTimeout(s.timer);
    current = null;
    s.btn.disabled = false;
    if (failed) showRetry(s.btn, s.original);
  }
  window.addEventListener('iosStudyResult', event => {
    const s = current, d = event.detail;
    if (!s || !d || d.id !== s.id) return;
    if (d.kind === 'opened') { clearTimeout(s.timer); return; }
    if (d.kind === 'rejected') { release(true); return; }
    if (d.kind !== 'progress' && d.kind !== 'closed') return;
    try {
      if (scope() !== s.owner || !Number.isFinite(d.position) || d.position < 0 || d.position > 86400) return;
      store(s.key, d.ended ? 0 : d.position);
      if (d.ended && !s.done) {
        s.done = true;
        if (!App.episodeProgress?.(s.series, Number(s.episode))?.modules?.watch) {
          App.markComplete(s.series, Number(s.episode), 'watch');
        }
      }
      if (d.kind === 'closed' && s.video.isConnected) {
        const t = d.ended ? 0 : d.position;
        s.video.currentTime = t;
      }
    } finally { if (d.kind === 'closed') release(false); }
  });

  const selector = 'video.hls-video-player[data-hls-src][data-series][data-episode]';
  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(selector)) mount(node);
    node.querySelectorAll(selector).forEach(mount);
  }
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) scan(node);
  }).observe(document.documentElement, { childList: true, subtree: true });
  scan(document.documentElement);
})();
