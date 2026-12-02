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
  mount(library, form, editor) {
    form._reanimeInputAbort?.abort();
    form._reanimeInputAbort = new AbortController();
    const panel = document.createElement('details');
    panel.className = 'reanime-source-panel';
    panel.innerHTML = '<summary>从 Reanime 搜索并添加片源</summary><p>先在上方选择本站影片资料，再搜索对应动画。每次添加当前影片或单集的线路；请核对版本、季数和集数。</p>'
      + '<label>Reanime 影片名称<input class="reanime-query" maxlength="80" placeholder="输入英文名或日文名，例如 Nausicaa"></label>'
      + '<button type="button" class="btn secondary reanime-search">搜索 Reanime</button>'
      + '<p class="reanime-status" role="status" aria-live="polite"></p><div class="reanime-results movie-meta-results"></div>'
      + '<div class="reanime-selection" hidden><p class="reanime-title"></p><a class="reanime-original" target="_blank" rel="noopener noreferrer">查看 Reanime 原页面</a>'
      + '<label>Reanime 集数<select class="reanime-episode"></select></label><label>版本<select class="reanime-language"><option value="dub">DUB · 英语配音</option><option value="sub">SUB · 原声字幕版</option></select></label>'
      + '<label>播放线路<select class="reanime-server"></select></label><p class="reanime-target"></p>'
      + '<label><input type="checkbox" class="reanime-confirm">我已核对影片、配音版本及对应季集</label>'
      + '<button type="button" class="btn secondary reanime-preview" disabled>测试所选线路</button> '
      + '<button type="button" class="btn reanime-import" disabled>填入当前影片片源</button>'
      + '<div class="reanime-preview-stage" hidden></div><p>填入后仍需点击「发布影片」或「批量发布剧集」保存。字幕由第三方播放器提供，本站字幕面板不会自动同步。</p></div>';
    editor.append(panel);
    const el = selector => panel.querySelector('.reanime-' + selector);
    const value = name => form.elements.namedItem(name).value;
    const target = () => [value('tmdb_id'), value('media_type'), value('season_number'), value('episode_number')].join(':');
    let anime = null, sources = [], request = 0;
    const active = token => token === request && panel.isConnected;
    const stopPreview = () => { el('preview-stage').replaceChildren(); el('preview-stage').hidden = true; };
    const message = text => { el('status').textContent = text; };
    const source = () => sources.find(item => item.language === el('language').value && item.server === el('server').value);
    const targetLabel = () => (value('title_zh') || value('title')) + (value('media_type') === 'tv'
      ? ' · 第 ' + value('season_number') + ' 季第 ' + value('episode_number') + ' 集' : ' · 电影');
    const updateButtons = () => {
      const ready = !!source() && Number(value('tmdb_id')) > 0 && !editor.hidden;
      el('preview').disabled = !ready;
      el('import').disabled = !ready || !el('confirm').checked;
      el('target').textContent = '将填入本站：《' + targetLabel() + '》；Reanime 第 ' + el('episode').value + ' 集。';
    };
    const resetLine = () => {
      stopPreview(); el('confirm').checked = false;
      el('server').replaceChildren();
      for (const item of sources.filter(item => item.language === el('language').value)) {
        el('server').append(new Option(item.server, item.server));
      }
      if ([...el('server').options].some(option => option.value === 'HD-2')) el('server').value = 'HD-2';
      if (!source()) message('所选版本暂无可用的 HD-1／HD-2 嵌入线路，可切换版本或手动添加。');
      else message('线路已找到，请先测试播放并核对配音。');
      updateButtons();
    };
    const loadSources = async () => {
      const token = ++request, expected = target(); sources = []; resetLine();
      if (!anime) return;
      message('正在查询所选集数的线路…');
      try {
        const body = await this.query({action: 'sources', slug: anime.slug, episode: el('episode').value});
        if (!active(token) || expected !== target()) return;
        sources = Array.isArray(body.sources) ? body.sources : [];
        resetLine();
      } catch (error) { if (active(token)) message(error.message); }
    };
    const selectAnime = async row => {
      const token = ++request, expected = target(); anime = null; sources = []; stopPreview();
      el('selection').hidden = true; message('正在读取影片和集数…');
      try {
        const body = await this.query({action: 'detail', slug: row.slug});
        if (!active(token) || expected !== target()) return;
        anime = body.anime;
        if (!anime || !Array.isArray(anime.episodes)) throw Error('影片集数资料不完整');
        if (anime.mediaType !== value('media_type')) throw Error('Reanime 影片类型与本站不同，请重新选择正确的电影或电视剧。');
        if (anime.tmdbId && Number(anime.tmdbId) !== Number(value('tmdb_id'))) {
          throw Error('Reanime 的 TMDB 编号与当前影片不同，请核对上方影片资料后重新搜索，避免添加错片。');
        }
        el('title').textContent = anime.title + ' · ' + (anime.year || '年份未知');
        el('original').href = anime.sourcePage;
        el('episode').replaceChildren(...anime.episodes.map(episode => new Option(
          '第 ' + episode.number + ' 集 · ' + episode.title + (episode.dub ? ' · DUB' : ''), String(episode.number))));
        const preferred = value('media_type') === 'movie' ? '1' : value('episode_number');
        if ([...el('episode').options].some(option => option.value === preferred)) el('episode').value = preferred;
        el('selection').hidden = false;
        if (!anime.episodes.length) { message('该影片暂无可查询的集数。'); return; }
        await loadSources();
      } catch (error) { if (active(token)) { anime = null; message(error.message); } }
    };
    const search = async () => {
      if (!library.admin()) { message('请先使用管理员账号登录。'); return; }
      if (!(Number(value('tmdb_id')) > 0)) { message('请先在上方搜索并选择本站影片资料，或编辑已有影片。'); return; }
      const q = el('query').value.trim();
      if (!q) { message('请输入影片名称，建议使用上方影片的英文名。'); return; }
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
    el('server').onchange = () => { stopPreview(); el('confirm').checked = false; updateButtons(); };
    el('confirm').onchange = updateButtons;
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
      if (!library.admin() || !el('confirm').checked || editor.hidden) return;
      const item = source(); if (!item) return;
      const existing = [...editor.querySelectorAll('.movie-source-url')].find(input => input.value.trim() === item.url);
      if (existing) { message('当前表单已存在这条片源，无需重复添加。'); return; }
      if (!editor._add(item)) { message('最多添加 20 条手动播放源，请先删除不用的线路。'); return; }
      stopPreview(); message('已填入《' + targetLabel() + '》片源，尚未保存。请点击表单底部的发布按钮。');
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
