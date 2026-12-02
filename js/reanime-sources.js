/* Reanime source lookup for the existing administrator-only, single-entry editor. */
window.ReanimeSources = {
  async query(params) {
    const response = await fetch('/.netlify/functions/reanime-sources?' + new URLSearchParams(params), {
      cache: 'no-store', signal: AbortSignal.timeout(30000)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(body.error || 'Reanime 查询暂不可用，请稍后重试或手动添加');
    return body;
  },
  async metadata(library, anime) {
    const normalize = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/case closed/g, 'detective conan').replace(/[^\p{L}\p{N}]/gu, '');
    const rows = await library.search(anime.title);
    const candidates = rows.filter(row => row.mediaType === anime.mediaType && (!anime.year || Number(row.year) === Number(anime.year)));
    const names = [anime.title, anime.nativeTitle].map(normalize).filter(Boolean);
    const exact = candidates.filter(row => [row.title,row.titleZh].some(title => names.includes(normalize(title))));
    const matched = exact.length === 1 ? exact[0] : candidates.length === 1 ? candidates[0] : null;
    if (!matched) throw Error('暂未找到唯一对应的影片资料，请尝试选择更准确的 Reanime 搜索结果。');
    return {...matched, posterUrl: matched.posterUrl || anime.posterUrl};
  },
  mount(library, form, editor) {
    form._reanimeInputAbort?.abort();
    form._reanimeInputAbort = new AbortController();
    const panel = document.createElement('details');
    panel.className = 'reanime-source-panel';
    panel.innerHTML = '<summary>从 Reanime 搜索并添加片源</summary><p>直接搜索并选择动画，影片资料和默认 DUB／HD-2 片源会自动带入。选择版本和线路后，点击「添加所选影片」即可保存。</p>'
      + '<label>Reanime 影片名称<input class="reanime-query" maxlength="80" placeholder="输入英文名或日文名，例如 Nausicaa"></label>'
      + '<button type="button" class="btn secondary reanime-search">搜索 Reanime</button>'
      + '<p class="reanime-status" role="status" aria-live="polite"></p><div class="reanime-results movie-meta-results"></div>'
      + '<div class="reanime-selection" hidden><p class="reanime-title"></p><a class="reanime-original" target="_blank" rel="noopener noreferrer">查看 Reanime 原页面</a>'
      + '<label>Reanime 集数<select class="reanime-episode"></select></label><label>版本<select class="reanime-language"><option value="dub">DUB · 英语配音</option><option value="sub">SUB · 原声字幕版</option></select></label>'
      + '<label>播放线路<select class="reanime-server"></select></label><p class="reanime-target"></p>'
      + '<button type="button" class="btn secondary reanime-preview" disabled>测试所选线路</button> '
      + '<button type="button" class="btn reanime-import" disabled>添加所选影片</button>'
      + '<div class="reanime-preview-stage" hidden></div><p>测试播放可选。点击「添加所选影片」会直接保存当前影片或单集；字幕由第三方播放器提供。</p></div>';
    editor.append(panel);
    const el = selector => panel.querySelector('.reanime-' + selector);
    const value = name => form.elements.namedItem(name).value;
    const target = () => [value('tmdb_id'), value('media_type'), value('season_number'), value('episode_number')].join(':');
    let anime = null, metadata = null, sources = [], request = 0, importedEntry = null;
    const active = token => token === request && panel.isConnected;
    const stopPreview = () => { el('preview-stage').replaceChildren(); el('preview-stage').hidden = true; };
    const message = text => { el('status').textContent = text; };
    const source = () => sources.find(item => item.language === el('language').value && item.server === el('server').value);
    const targetLabel = () => (value('title_zh') || value('title')) + (value('media_type') === 'tv'
      ? ' · 第 ' + value('season_number') + ' 季第 ' + value('episode_number') + ' 集' : ' · 电影');
    const updateButtons = () => {
      const ready = !!source() && Number(value('tmdb_id')) > 0 && !editor.hidden;
      el('preview').disabled = !ready;
      el('import').disabled = !ready;
      el('target').textContent = '将填入本站：《' + targetLabel() + '》；Reanime 第 ' + el('episode').value + ' 集。';
    };
    const fillSource = () => {
      const item = source(); if (!item) return false;
      const duplicate = [...editor.querySelectorAll('.movie-source-url')].find(input => input.value.trim() === item.url);
      if (importedEntry?.isConnected && (!duplicate || duplicate.closest('.movie-source-entry') !== importedEntry)) importedEntry.remove();
      if (duplicate) { importedEntry = null; return true; }
      importedEntry = editor._add(item);
      if (!importedEntry) { message('最多添加 20 条手动播放源，请先删除不用的线路。'); return false; }
      return true;
    };
    const resetLine = () => {
      stopPreview();
      el('server').replaceChildren();
      for (const item of sources.filter(item => item.language === el('language').value)) {
        el('server').append(new Option(item.server, item.server));
      }
      if ([...el('server').options].some(option => option.value === 'HD-2')) el('server').value = 'HD-2';
      if (!source()) message('所选版本暂无可用的 HD-1／HD-2 嵌入线路，可切换版本或手动添加。');
      else { fillSource(); message('已自动带入影片资料和所选片源，点击「添加所选影片」即可保存。'); }
      updateButtons();
    };
    const loadSources = async () => {
      if (!anime || !metadata) return;
      const episode = Number(el('episode').value);
      if (!Number.isSafeInteger(episode) || episode < 1) return;
      form._applyReanime(anime,metadata,episode);identity=target();importedEntry=null;
      const token = ++request, expected = target(); sources = []; resetLine();
      message('正在查询所选集数的线路…');
      try {
        const body = await this.query({action: 'sources', slug: anime.slug, episode: el('episode').value});
        if (!active(token) || expected !== target()) return;
        sources = Array.isArray(body.sources) ? body.sources : [];
        resetLine();
      } catch (error) { if (active(token)) message(error.message); }
    };
    const selectAnime = async row => {
      const token = ++request, expected = target(); anime = null; metadata = null; sources = []; stopPreview();
      el('selection').hidden = true; message('正在读取影片和集数…');
      try {
        const body = await this.query({action: 'detail', slug: row.slug});
        if (!active(token) || expected !== target()) return;
        const selectedAnime = body.anime;
        if (!selectedAnime || !Array.isArray(selectedAnime.episodes)) throw Error('影片集数资料不完整');
        message('正在自动匹配影片资料…');
        const matchedMetadata = await this.metadata(library,selectedAnime);
        if (!active(token) || expected !== target()) return;
        anime = selectedAnime; metadata = matchedMetadata;
        el('title').textContent = anime.title + ' · ' + (anime.year || '年份未知');
        el('original').href = anime.sourcePage;
        el('episode').replaceChildren(...anime.episodes.map(episode => new Option(
          '第 ' + episode.number + ' 集 · ' + episode.title + (episode.dub ? ' · DUB' : ''), String(episode.number))));
        const sameTitle = Number(metadata.tmdbId) === Number(value('tmdb_id')) && metadata.mediaType === value('media_type');
        const preferred = anime.mediaType === 'movie' || !sameTitle ? '1' : value('episode_number');
        if ([...el('episode').options].some(option => option.value === preferred)) el('episode').value = preferred;
        el('selection').hidden = false;
        if (!anime.episodes.length) { message('该影片暂无可查询的集数。'); return; }
        await loadSources();
      } catch (error) { if (active(token)) { anime = null; message(error.message); } }
    };
    const search = async () => {
      if (!library.admin()) { message('请先使用管理员账号登录。'); return; }
      const q = el('query').value.trim();
      if (!q) { message('请输入影片名称，建议使用英文名或日文名。'); return; }
      const token = ++request; anime = null; sources = []; stopPreview();
      el('selection').hidden = true; el('results').replaceChildren(); message('正在搜索 Reanime…');
      el('search').disabled = true;
      try {
        const body = await this.query({q});
        if (!active(token)) return;
        const results = body.results || [];
        for (const row of results) {
          const button = document.createElement('button'); button.type = 'button'; button.className = 'movie-meta-result';
          const label = document.createElement('span'), title = document.createElement('strong'), detail = document.createElement('small');
          title.textContent = row.title; detail.textContent = [row.nativeTitle, row.year, row.format, row.episodes + ' 集'].filter(Boolean).join(' · ');
          label.append(title, detail); button.append(label);
          button.onclick = () => { void selectAnime(row); }; el('results').append(button);
        }
        message(results.length ? '找到 ' + results.length + ' 部动画，请选择正确影片。' : '没有找到匹配动画，请尝试英文名或日文名。');
      } catch (error) { if (active(token)) message(error.message); }
      finally { if (panel.isConnected) el('search').disabled = false; }
    };
    panel.addEventListener('toggle', () => { if (panel.open && !el('query').value) el('query').value = value('title').slice(0, 80); });
    el('search').onclick = search;
    el('query').onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); void search(); } };
    el('episode').onchange = () => { void loadSources(); };
    el('language').onchange = resetLine;
    el('server').onchange = () => { stopPreview(); fillSource(); updateButtons(); };
    el('preview').onclick = () => {
      const item = source(); if (!item) return;
      stopPreview();
      const frame = document.createElement('iframe'); frame.src = item.url; frame.title = 'Reanime 所选线路播放测试';
      frame.referrerPolicy = 'no-referrer'; frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'; frame.allowFullscreen = true;
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      el('preview-stage').append(frame); el('preview-stage').hidden = false;
      message('请在测试播放器中确认声音、字幕和画面；若被拒绝嵌入或无法播放，请切换线路。');
    };
    el('import').onclick = () => {
      if (!library.admin() || editor.hidden || !source() || !fillSource()) return;
      stopPreview();form.requestSubmit();
    };
    // Parent episode/type fields can change without rebuilding the source editor.
    let identity = target();
    form.addEventListener('input', () => {
      if (!panel.isConnected) return;
      if (identity !== target()) {
        identity = target(); request++; anime = null; sources = []; stopPreview();
        el('selection').hidden = true; el('results').replaceChildren(); el('search').disabled = false;
        message('当前影片或季集已变化，请重新搜索并核对对应片源。');
      }
      updateButtons();
    }, {signal: form._reanimeInputAbort.signal});
  }
};
