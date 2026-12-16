import { escapeHTML as esc } from './model.js';

export function setupMovieSearch({ onSelect, isDuplicate }) {
  const $ = s => document.querySelector(s);
  let sequence = 0, controller, timer, selected = {}, results = [], media = 'movie', label = '电影';
  function cancel() { sequence++; controller?.abort(); clearTimeout(timer); }
  function mode(search) {
    if (!search) cancel();
    $('#movie-search-panel').hidden = !search;
    $('#movie-search-mode').setAttribute('aria-pressed', String(search));
    $('#movie-manual-mode').setAttribute('aria-pressed', String(!search));
  }
  async function request(params, signal) {
    const response = await fetch(`/.netlify/functions/shiguang-movies?${new URLSearchParams({ ...params, type: media })}`, { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `${label}搜索暂时不可用，请稍后再试或手动添加。`);
    return data;
  }
  async function search() {
    cancel(); const current = sequence;
    const query = $('#movie-query').value.trim();
    $('#movie-results').replaceChildren(); results = [];
    if (!query) { $('#movie-search-status').textContent = `请输入${label}名称。`; return; }
    controller = new AbortController();
    $('#movie-search-status').textContent = `正在搜索${label}…`;
    try {
      const data = await request({ q: query }, controller.signal);
      if (current !== sequence) return;
      results = data.results;
      $('#movie-search-status').textContent = results.length ? `找到 ${results.length} 部${label}，点击选择后可继续补充观看记录。` : `没有找到匹配的${label}，换个名称试试，或切换手动添加。`;
      $('#movie-results').innerHTML = results.map((movie, index) => `<button type="button" class="movie-result" data-movie-index="${index}">${movie.poster ? `<img src="${esc(movie.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="movie-no-poster">暂无海报</span>'}<span><strong>${esc(movie.title)}</strong><small>${esc(movie.release_date?.slice(0, 4) || '年份待补充')} · ${esc(movie.original_title || movie.title)}</small>${isDuplicate(movie.id, media) ? '<small>已在收藏中</small>' : ''}</span></button>`).join('');
    } catch (error) { if (current === sequence && error.name !== 'AbortError') $('#movie-search-status').textContent = error.message; }
  }
  $('#movie-search-mode').addEventListener('click', () => mode(true));
  $('#movie-manual-mode').addEventListener('click', () => mode(false));
  $('#movie-search-button').addEventListener('click', search);
  $('#movie-query').addEventListener('input', () => { cancel(); timer = setTimeout(search, 400); });
  $('#movie-query').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); search(); } });
  $('#movie-results').addEventListener('click', async event => {
    const button = event.target.closest('[data-movie-index]'); if (!button) return;
    const movie = results[Number(button.dataset.movieIndex)]; if (!movie) return;
    if (isDuplicate(movie.id, media)) { $('#movie-search-status').textContent = `这部${label}已在收藏中，可关闭窗口后编辑原记录。`; return; }
    cancel(); const current = sequence; controller = new AbortController();
    $('#movie-search-status').textContent = '正在读取影片资料…';
    try {
      const details = await request({ id: movie.id }, controller.signal);
      if (current !== sequence) return;
      selected = { tmdb_id: details.id, release_date: details.release_date, original_title: details.original_title };
      onSelect(details, media);
      $('#movie-search-status').textContent = `已选择《${details.title}》${details.release_date ? `（${details.release_date.slice(0, 4)}）` : ''}，${media === 'tv' ? '剧名、主创和海报' : '片名、导演和海报'}已填入下方。补充评分与感想后点击保存。`;
      $('#movie-results').replaceChildren();
    } catch (error) { if (current === sequence && error.name !== 'AbortError') $('#movie-search-status').textContent = error.message; }
  });
  $('#editor-dialog').addEventListener('close', cancel);
  return {
    reset(enabled, metadata = {}, editing = false, kind = 'film') {
      media = kind === 'series' ? 'tv' : 'movie'; label = media === 'tv' ? '剧集' : '电影';
      $('#movie-query').placeholder = media === 'tv' ? '输入中文或英文剧名，如：琅琊榜' : '输入中文或英文片名，如：星际穿越';
      $('#movie-query-label').textContent = `搜索${label}`;
      $('#movie-search-button').textContent = `搜索${label}`;
      $('#movie-lookup .movie-modes').setAttribute('aria-label', `${label}添加方式`);
      cancel(); selected = enabled ? { ...metadata } : {}; results = [];
      $('#movie-lookup').hidden = !enabled;
      $('#movie-query').value = ''; $('#movie-results').replaceChildren();
      $('#movie-search-status').textContent = '搜索影片，选择后自动填写下方资料。'; mode(!editing);
    },
    metadata() { return { ...selected }; }
  };
}
