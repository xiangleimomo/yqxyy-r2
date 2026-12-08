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
    $('film').replaceChildren(new Option('��ѡ��ӰƬ������д�·����', ''));
    const films = catalog.filter(f => `${f.titleZh || ''} ${f.title || ''} ${f.year || ''}`.toLowerCase().includes(query));
    for (const film of films) $('film').add(new Option(`${film.titleZh || film.title} �� ${film.year || ''}`, String(film.tmdbId)));
    if (films.some(f => String(f.tmdbId) === selected)) $('film').value = selected;
  }
  async function read(response) {
    let data;
    try { data = await response.json(); } catch { throw Error('������Ӧ�쳣�����Ժ����ԡ�'); }
    if (!response.ok) throw Error(response.status === 429 ? '����϶࣬���Ժ����ԡ�' : data.message || '�ƶ˽���������ʱ�����á�');
    return data;
  }
  let libraryPromise;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!libraryPromise) libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';
      script.onload = () => window.Hls ? resolve(window.Hls) : reject(Error('������δ�ܼ��ء�'));
      script.onerror = () => { libraryPromise = null; script.remove(); reject(Error('������δ�ܼ��أ�������������½�����')); };
      document.head.appendChild(script);
    });
    return libraryPromise;
  }
  async function attach(data, run) {
    const source = data.source;
    let u;
    try { u = new URL(source?.url); } catch { throw Error('����û�з�����Ч�Ĳ��ŵ�ַ��'); }
    if (u.protocol !== 'https:' || u.username || u.password || source.type !== 'hls') throw Error('���ŵ�ַ��ʽ����֧�֡�');
    currentUrl = u.href;
    $('source').value = currentUrl;
    $('quality').textContent = source.qualities?.length ? `���嵥�г��Ļ��ʣ�${source.qualities.join(' / ')}����ʵ�ʲ���Ϊ׼��` : '�ѻ�ȡ HLS ���嵥��';
    const film = catalog.find(f => f.tmdbId === data.tmdbId);
    $('resultTitle').textContent = `${film?.titleZh || film?.title || `ӰƬ ${data.tmdbId}`} �� ����Ԥ��`;
    $('result').hidden = false;
    playbackStatus('��ַ�ѻ�ȡ�������������֤���š�');
    status(data.cached ? '��ȡ�ý��ڽ���������������š�' : '�ƶ˽�����ɣ��������š�');
    const video = $('video');
    if (video.canPlayType('application/vnd.apple.mpegurl')) video.src = currentUrl;
    else {
      const Hls = await loadHls();
      if (run !== generation) return;
      if (!Hls.isSupported()) throw Error('��ǰ�������֧�ִ˲��ŷ�ʽ���ɸ��Ƶ�ַ�򷵻�ԭ����ҳ��');
      hls = new Hls();
      hls.on(Hls.Events.ERROR, (_, error) => {
        if (run !== generation || !error.fatal) return;
        hls?.stopLoad();
        playbackStatus('��ַ�ѻ�ȡ�����������δ�ܲ��ţ������ܵ����򡢷������ƻ��ַʧЧӰ�졣���ֶ����½�����', true);
      });
      hls.loadSource(currentUrl); hls.attachMedia(video);
    }
  }
  async function resolve(refresh = false) {
    if (!$('resolveForm').reportValidity()) return;
    stopRequest(); const run = generation; clearPlayer();
    active = new AbortController(); const signal = active.signal;
    $('resolve').disabled = true; $('refresh').disabled = true;
    status('�����ύ�ƶ˽�������');
    try {
      const target = { tmdbId: Number($('tmdb').value), provider: $('provider').value, refresh };
      let data = await read(await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(target), signal }));
      const deadline = Date.now() + 150_000;
      while (['queued', 'running'].includes(data.status)) {
        if (run !== generation) return;
        status(data.message);
        if (Date.now() >= deadline) throw Error('�ȴ�������ʱ�����Ժ��ֶ����ԡ�');
        await new Promise((done, reject) => {
          const aborted = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
          const timer = setTimeout(() => { signal.removeEventListener('abort', aborted); done(); }, 3000);
          signal.addEventListener('abort', aborted, { once: true });
        });
        data = await read(await fetch(`${api}?job=${encodeURIComponent(data.id)}`, { cache: 'no-store', signal }));
      }
      if (run !== generation) return;
      if (data.status !== 'ready') throw Error(data.message || '����δ��ȡ�����ŵ�ַ��');
      await attach(data, run);
    } catch (error) {
      if (run === generation && error.name !== 'AbortError') status(error.message || '����ʧ�ܣ����Ժ����ԡ�', true);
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
    status('ӰƬ���л���������ȡ���ŵ�ַ��');
  }
  $('film').onchange = () => { if ($('film').value) { $('tmdb').value = $('film').value; resetSelection(); } };
  $('tmdb').oninput = resetSelection;
  $('video').addEventListener('timeupdate', () => {
    if (currentUrl && $('video').currentTime >= 2 && !playbackStarted) { playbackStarted = true; playbackStatus('�ѹ۲쵽����ʱ���ƽ���'); }
  });
  $('video').addEventListener('error', () => { if (currentUrl) playbackStatus('δ�ܲ��Ŵ˵�ַ�����ֶ����½����򷵻�ԭ����ҳ��', true); });
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(currentUrl); $('copy').textContent = '�Ѹ���'; }
    catch { $('source').focus(); $('source').select(); $('copy').textContent = '�븴����ѡ�еĵ�ַ'; }
  };
  window.addEventListener('pagehide', () => { stopRequest(); clearPlayer(); });
  fetch('/data/movie-hub-catalog.json', { cache: 'no-store' }).then(read).then(data => {
    catalog = (data.films || []).filter(f => Number.isSafeInteger(f.tmdbId) && f.tmdbId > 0);
    renderCatalog(); $('catalogNote').textContent = `������ ${catalog.length} ��ӰƬ��Ҳ����д��ȷ�ϵ� TMDB ��š�`;
  }).catch(() => { $('film').replaceChildren(new Option('Ŀ¼��ʱ�����ã�����д�·����', '')); $('catalogNote').textContent = 'ӰƬĿ¼δ���أ���ʹ�ñ�ż���������'; });
  const id = new URL(location.href).searchParams.get('tmdb');
  if (/^[1-9]\d{0,8}$/.test(id || '')) $('tmdb').value = id;
})();
