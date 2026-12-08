(() => {
  'use strict';
  const api = '/.netlify/functions/movie-cloud';
  const $ = id => document.getElementById(id);
  let catalog = [], active = null, hls = null, generation = 0, currentUrl = '', playbackStarted = false;
  const status = (text, error = false) => { $('status').textContent = text; $('status').dataset.error = String(error); };
  const playbackStatus = (text, error = false) => { $('playbackStatus').textContent = text; $('playbackStatus').dataset.error = String(error); };
  function clearPlayer() {
    hls?.destroy(); hls = null;
    $('video').pause(); $('video').removeAttribute('src'); $('video').load();
    $('result').hidden = true; currentUrl = ''; playbackStarted = false;
  }
  function stopRequest() { generation++; active?.abort(); active = null; }
  function renderCatalog() {
    const query = $('filmSearch').value.trim().toLowerCase(), selected = $('film').value;
    $('film').replaceChildren(new Option('请选择影片，或填写下方编号', ''));
    const films = catalog.filter(f => `${f.titleZh || ''} ${f.title || ''} ${f.year || ''}`.toLowerCase().includes(query));
    for (const film of films) $('film').add(new Option(`${film.titleZh || film.title} · ${film.year || ''}`, String(film.tmdbId)));
    if (films.some(f => String(f.tmdbId) === selected)) $('film').value = selected;
  }
  async function read(response) {
    let data;
    try { data = await response.json(); } catch { throw Error('服务响应异常，请稍后重试。'); }
    if (!response.ok) throw Error(response.status === 429 ? '请求较多，请稍候再试。' : data.message || '云端解析服务暂时不可用。');
    return data;
  }
  let libraryPromise;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!libraryPromise) libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';
      script.onload = () => window.Hls ? resolve(window.Hls) : reject(Error('播放器未能加载。'));
      script.onerror = () => { libraryPromise = null; script.remove(); reject(Error('播放器未能加载，请检查网络后重新解析。')); };
      document.head.appendChild(script);
    });
    return libraryPromise;
  }
  async function attach(data, run) {
    const source = data.source;
    let u;
    try { u = new URL(source?.url); } catch { throw Error('服务没有返回有效的播放地址。'); }
    if (u.protocol !== 'https:' || u.username || u.password || source.type !== 'hls') throw Error('播放地址格式不受支持。');
    currentUrl = u.href;
    $('source').value = currentUrl;
    $('quality').textContent = source.qualities?.length ? `主清单列出的画质：${source.qualities.join(' / ')}（以实际播放为准）` : '已获取 HLS 主清单。';
    const film = catalog.find(f => f.tmdbId === data.tmdbId);
    $('resultTitle').textContent = `${film?.titleZh || film?.title || `影片 ${data.tmdbId}`} · 播放预览`;
    $('result').hidden = false;
    playbackStatus('地址已获取，点击播放器验证播放。');
    status(data.cached ? '已取得近期解析结果，请点击播放。' : '云端解析完成，请点击播放。');
    const video = $('video');
    if (video.canPlayType('application/vnd.apple.mpegurl')) video.src = currentUrl;
    else {
      const Hls = await loadHls();
      if (run !== generation) return;
      if (!Hls.isSupported()) throw Error('当前浏览器不支持此播放方式，可复制地址或返回原播放页。');
      hls = new Hls();
      hls.on(Hls.Events.ERROR, (_, error) => {
        if (run !== generation || !error.fatal) return;
        hls?.stopLoad();
        playbackStatus('地址已获取，但本浏览器未能播放；可能受到跨域、访问限制或地址失效影响。可手动重新解析。', true);
      });
      hls.loadSource(currentUrl); hls.attachMedia(video);
    }
  }
  async function resolve(refresh = false) {
    if (!$('resolveForm').reportValidity()) return;
    stopRequest(); const run = generation; clearPlayer();
    active = new AbortController(); const signal = active.signal;
    $('resolve').disabled = true; $('refresh').disabled = true;
    status('正在提交云端解析任务…');
    try {
      const target = { tmdbId: Number($('tmdb').value), provider: $('provider').value, refresh };
      let data = await read(await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(target), signal }));
      if (run !== generation) return;
      if (data.start) {
        const started = await fetch('/.netlify/functions/movie-cloud-worker', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data.start), signal });
        if (started.status !== 202) throw Error('云端任务未能启动，请稍后手动重试。');
        delete data.start;
      }
      const deadline = Date.now() + 150_000;
      while (['queued', 'running'].includes(data.status)) {
        if (run !== generation) return;
        status(data.message);
        if (Date.now() >= deadline) throw Error('等待解析超时，请稍后手动重试。');
        await new Promise((done, reject) => {
          const aborted = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
          const timer = setTimeout(() => { signal.removeEventListener('abort', aborted); done(); }, 3000);
          signal.addEventListener('abort', aborted, { once: true });
        });
        data = await read(await fetch(`${api}?job=${encodeURIComponent(data.id)}`, { cache: 'no-store', signal }));
      }
      if (run !== generation) return;
      if (data.status !== 'ready') throw Error(data.message || '本次未获取到播放地址。');
      await attach(data, run);
    } catch (error) {
      if (run === generation && error.name !== 'AbortError') status(error.message || '解析失败，请稍后重试。', true);
    } finally {
      if (run === generation) { $('resolve').disabled = false; $('refresh').disabled = false; $('refresh').hidden = false; active = null; }
    }
  }
  $('resolveForm').onsubmit = event => { event.preventDefault(); resolve(); };
  $('refresh').onclick = () => resolve(true);
  $('filmSearch').oninput = renderCatalog;
  function resetSelection() {
    stopRequest(); clearPlayer(); $('source').value = '';
    $('resolve').disabled = false; $('refresh').disabled = false; $('refresh').hidden = true;
    status('影片已切换，请点击获取播放地址。');
  }
  $('film').onchange = () => { if ($('film').value) { $('tmdb').value = $('film').value; resetSelection(); } };
  $('tmdb').oninput = () => { $('film').value = $('tmdb').value; resetSelection(); };
  $('video').addEventListener('timeupdate', () => {
    if (currentUrl && $('video').currentTime >= 2 && !playbackStarted) { playbackStarted = true; playbackStatus('已观察到播放时间推进。'); }
  });
  $('video').addEventListener('error', () => { if (currentUrl) playbackStatus('未能播放此地址，可手动重新解析或返回原播放页。', true); });
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(currentUrl); $('copy').textContent = '已复制'; }
    catch { $('source').focus(); $('source').select(); $('copy').textContent = '请复制已选中的地址'; }
  };
  window.addEventListener('pagehide', () => { stopRequest(); clearPlayer(); });
  fetch('/data/movie-hub-catalog.json', { cache: 'no-store' }).then(read).then(data => {
    catalog = (data.films || []).filter(f => Number.isSafeInteger(f.tmdbId) && f.tmdbId > 0);
    renderCatalog(); $('catalogNote').textContent = `已载入 ${catalog.length} 部影片。也可填写已确认的 TMDB 编号。`;
  }).catch(() => { $('film').replaceChildren(new Option('目录暂时不可用，请填写下方编号', '')); $('catalogNote').textContent = '影片目录未加载，可使用编号继续解析。'; });
  const id = new URL(location.href).searchParams.get('tmdb');
  if (/^[1-9]\d{0,8}$/.test(id || '')) $('tmdb').value = id;
})();
