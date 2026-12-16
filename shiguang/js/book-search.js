import { escapeHTML as esc } from './model.js';
export function setupBookSearch({ onSelect, isDuplicate }) {
  const $ = selector => document.querySelector(selector);
  const providerName = () => $('#book-provider').value === 'zlib' ? 'Z-Library' : '微信读书';
  function updateSource() {
    cancel(); $('#book-results').replaceChildren(); results = [];
    const zlib = $('#book-provider').value === 'zlib';
    $('#book-external-search').hidden = !zlib;
    $('#book-external-link').href = `https://z-lib.by/s/${encodeURIComponent($('#book-query').value.trim())}`;
    $('#book-source-credit').textContent = providerName();
    $('#book-source-credit').href = zlib ? 'https://z-lib.by/' : 'https://weread.qq.com/';
    $('#book-search-status').textContent = zlib ? '搜索 Z-Library 的书名、作者与封面。若需要浏览器验证，可使用下方原站搜索入口。' : '搜索书名或作者，选择后自动填写资料与高清封面。';
  }
  let sequence = 0, controller, timer, selected = {}, results = [];
  function cancel() { sequence++; controller?.abort(); clearTimeout(timer); }
  function mode(search) {
    if (!search) cancel();
    $('#book-search-panel').hidden = !search;
    $('#book-search-mode').setAttribute('aria-pressed', String(search));
    $('#book-manual-mode').setAttribute('aria-pressed', String(!search));
  }
  async function search() {
    cancel(); const current = sequence;
    const query = $('#book-query').value.trim();
    const provider = $('#book-provider').value;
    $('#book-external-link').href = `https://z-lib.by/s/${encodeURIComponent(query)}`;
    $('#book-results').replaceChildren(); results = [];
    if (!query) { $('#book-search-status').textContent = '请输入书名或作者。'; return; }
    controller = new AbortController();
    $('#book-search-status').textContent = `正在搜索${providerName()}…`;
    try {
      const response = await fetch(`/.netlify/functions/shiguang-books?${new URLSearchParams({ q: query, provider })}`, { signal: controller.signal });
      const data = await response.json();
      if (current !== sequence) return;
      if (!response.ok) throw new Error(data.error || '图书搜索暂时不可用，请手动添加。');
      results = data.results;
      $('#book-search-status').textContent = results.length ? `找到 ${results.length} 本图书，选择后自动填写书名、作者和${provider === 'zlib' ? '封面' : '高清封面'}。` : '没有找到匹配的图书，可换个书名、搜索作者，或手动添加。';
      $('#book-results').innerHTML = results.map((book, index) => `<button type="button" class="movie-result" data-book-index="${index}">${book.cover ? `<img src="${esc(book.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="movie-no-poster">暂无封面</span>'}<span><strong>${esc(book.title)}</strong><small>${esc(book.author || '作者待补充')}${book.publisher ? ` · ${esc(book.publisher)}` : ''}</small>${isDuplicate(book.id, book.provider || $('#book-provider').value) ? '<small>已在收藏中</small>' : ''}</span></button>`).join('');
    } catch (error) {
      if (current === sequence && error.name !== 'AbortError') $('#book-search-status').textContent = error.message || '图书搜索暂时不可用，请手动添加。';
    }
  }
  $('#book-provider').addEventListener('change', updateSource);
  $('#book-search-mode').addEventListener('click', () => mode(true));
  $('#book-manual-mode').addEventListener('click', () => mode(false));
  $('#book-search-button').addEventListener('click', search);
  $('#book-query').addEventListener('input', () => { cancel(); $('#book-external-link').href = `https://z-lib.by/s/${encodeURIComponent($('#book-query').value.trim())}`; timer = setTimeout(search, 500); });
  $('#book-query').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); search(); } });
  $('#book-results').addEventListener('click', event => {
    const button = event.target.closest('[data-book-index]');
    const book = button && results[Number(button.dataset.bookIndex)]; if (!book) return;
    if (isDuplicate(book.id, book.provider || $('#book-provider').value)) { $('#book-search-status').textContent = '这本书已在收藏中，可关闭窗口后编辑原记录。'; return; }
    cancel(); selected = { [(book.provider || $('#book-provider').value) === 'zlib' ? 'zlib_id' : 'weread_id']: book.id, publisher: book.publisher };
    onSelect(book); $('#book-results').replaceChildren();
    $('#book-search-status').textContent = `已选择《${book.title}》，书名、作者和封面已填入下方。补充阅读日期、评分与感想后保存。`;
  });
  $('#editor-dialog').addEventListener('close', cancel);
  return {
    reset(enabled, metadata = {}, editing = false) {
      cancel(); selected = enabled ? { ...metadata } : {}; results = [];
      $('#book-lookup').hidden = !enabled; $('#book-query').value = ''; $('#book-results').replaceChildren();
      updateSource(); mode(!editing);
    },
    metadata() { return { ...selected }; }
  };
}
