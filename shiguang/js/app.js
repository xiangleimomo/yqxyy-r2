import { simplifyMusic } from './chinese.js';
import { setupMusicLibrary } from './music-library.js';
import { setupMusicEditor } from './music-editor.js';
import { galleryHTML, mountGallery, setupTravelEditor } from './travel-gallery.js';
import { setupBookSearch } from './book-search.js';
import { lowerWereadCover } from './book-covers.js';
import { setupMovieSearch } from './movie-search.js';
import { KINDS, STATUSES, escapeHTML as esc, safeURL, normalizeEntry, localDate, weekStart, shiftDate } from './model.js';
import { SECTIONS, CHARACTERS, LOSS_REASONS, navigation, renderPage, pathFor, profileImage, artwork, fallback, stars } from './views.js';
import { icon } from './icons.js';
import { preparePhoto } from './photos.js';
import { setupAccounts } from './account.js';
import { mountGlobe } from './globe.js';
import * as store from './store.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const state = { page: 'profile', sub: '', query: '', year: 'all', status: 'all', sort: 'date', filtersOpen: false, memoryKind: 'all', selectedWeek: weekStart(), month: localDate().slice(0, 7), compare: ['', ''], character: '', gameResult: '', lossReason: '' };
let entries = [];
let profile = { ...store.DEFAULT_PROFILE };
let social = { followers: 0, following: 0 };
let loadError = false;
let activeUserId = null;
let refreshSequence = 0;
let pendingPhoto = null, pendingLocalPhoto = '', removeExistingPhoto = false;
let editingEntry = null, deletingEntry = null;
let disposeGallery = () => {};
let toastTimer, peopleSequence = 0, disposeGlobe = null;
const musicLibrary = setupMusicLibrary({ getEntries: () => entries, refresh: refreshData, edit: entry => openEditor(entry || null, {kind:'music'}), toast });

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4200);
}

function showDialog(dialog) { if (!dialog.open) dialog.showModal(); }
$$('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
}));

function render() {
  const focused = document.activeElement?.closest('#app') ? document.activeElement : null;
  const focusId = focused?.id;
  const selection = focused instanceof HTMLInputElement ? [focused.selectionStart, focused.selectionEnd] : null;
  disposeGlobe?.(); disposeGlobe = null;
  $('#primary-nav').innerHTML = navigation(profile, state.page);
  $('#nav-name').textContent = profile.display_name;
  $('#nav-avatar').src = profileImage(profile);
  $$('.header-person, .brand-emblem').forEach(link => link.href = pathFor(profile));
  $('#account-button').innerHTML = `${icon(store.currentUser() ? 'logout' : 'profile')}${store.currentUser() ? '账户' : '登录'}`;
  $('#storage-label').textContent = store.currentUser() ? '账户收藏 · 仅自己可见' : '本机体验 · 登录后可保存到账户';
  $('#add-button').hidden = state.page === 'profile';
  $('#add-button').innerHTML = icon('plus');
  $('#app').innerHTML = renderPage({ ...state, entries, profile, social, user: store.currentUser(), loadError });
  musicLibrary.mount($('#app'));
  document.title = `${SECTIONS[state.page].name} · 拾光馆`;
  if ($('#globe-canvas')) disposeGlobe = mountGlobe($('#globe-canvas'), entries.filter(e => e.kind === 'place'), id => showDetail(entries.find(e => e.id === id)));
  if (focusId && $(`#${focusId}`)) {
    const target = $(`#${focusId}`);
    target.focus({ preventScroll: true });
    if (selection && selection[0] !== null) target.setSelectionRange(...selection);
  }
}

async function refreshData() {
  const sequence = ++refreshSequence;
  const identity = store.currentUser()?.id || null;
  try {
    const [records, data, counts] = await Promise.all([store.listEntries(), store.getProfile(), store.socialSummary()]);
    if (sequence !== refreshSequence || identity !== (store.currentUser()?.id || null)) return;
    entries = records.map(simplifyMusic); profile = data; social = counts; loadError = false; render();
  } catch (error) {
    if (sequence !== refreshSequence || identity !== (store.currentUser()?.id || null)) return;
    loadError = true; toast(error.message); render();
  }
}

function resetFilters() { Object.assign(state, { query: '', year: 'all', status: 'all', sort: 'date', memoryKind: 'all' }); }

function route({ scroll = false } = {}) {
  const legacy = { '#collection/books': ['library', ''], '#collection/films': ['theatre', ''], '#collection/places': ['globe', ''], '#collection': ['library', ''], '#home': ['profile', ''] }[location.hash];
  const parts = location.pathname.split('/').filter(Boolean).slice(1);
  const nextPage = legacy?.[0] || (Object.hasOwn(SECTIONS, parts[1]) ? parts[1] : 'profile');
  const validSubs = (SECTIONS[nextPage].tabs || []).map(item => item[0]);
  const proposedSub = legacy?.[1] || parts[2] || '';
  const nextSub = validSubs.includes(proposedSub) ? proposedSub : nextPage === 'fitness' ? 'progress' : '';
  if (state.page !== nextPage) resetFilters();
  Object.assign(state, { page: nextPage, sub: nextSub });
  // Leave Supabase's confirmation/recovery hash in place until Auth consumes it.
  if (legacy || parts.length === 0) history.replaceState(null, '', pathFor(profile, nextPage, nextSub) + (legacy ? '' : location.hash));
  render();
  if (scroll) window.scrollTo({ top: 0, behavior: 'instant' });
}

function navigate(page, sub = '') {
  history.pushState({ archive: true }, '', pathFor(profile, page, sub));
  route({ scroll: true });
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-route]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault(); history.pushState({ archive: true }, '', link.href); route({ scroll: true });
});
window.addEventListener('popstate', () => route({ scroll: true }));
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#collection') || location.hash === '#home') route(); });
$('#back-button').innerHTML = icon('back');
function goBack() { if (history.state?.archive) history.back(); else navigate('profile'); }
$('#back-button').addEventListener('click', goBack);

document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const lowerCover = lowerWereadCover(image.src);
  if (lowerCover && !image.dataset.coverRetried) { image.dataset.coverRetried = 'true'; image.src = lowerCover; return; }
  if (image.dataset.entryImage) {
    const entry = entries.find(item => item.id === image.dataset.entryImage);
    if (entry) image.outerHTML = fallback(entry);
  } else if (image.id === 'nav-avatar' || image.closest('.profile-avatar')) {
    if (!image.src.endsWith('/shiguang/assets/reference/profile-default.png')) image.src = '/shiguang/assets/reference/profile-default.png';
  } else if (image.classList.contains('profile-banner') && !image.src.endsWith('/shiguang/assets/reference/profile-banner.png')) image.src = '/shiguang/assets/reference/profile-banner.png';
}, true);

$('#app').addEventListener('input', event => {
  if (event.target.id === 'search-input') { state.query = event.target.value; render(); }
});
$('#app').addEventListener('change', event => {
  const key = { 'year-filter': 'year', 'status-filter': 'status', 'sort-select': 'sort', 'character-filter': 'character', 'result-filter': 'gameResult', 'reason-filter': 'lossReason' }[event.target.id];
  if (key) { state[key] = event.target.value; render(); }
  if (event.target.dataset.compare !== undefined) { state.compare[Number(event.target.dataset.compare)] = event.target.value; render(); }
});

$('#app').addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  const data = button.dataset;
  try {
    if (data.open) return showDetail(entries.find(e => e.id === data.open));
    if (data.favorite) { button.disabled = true; await store.toggleFavorite(entries.find(e => e.id === data.favorite)); return await refreshData(); }
    if (data.signature) return openSignatures(data.signature);
    if (data.memoryKind) { state.memoryKind = data.memoryKind; return render(); }
    if (data.week) { state.selectedWeek = data.week; return render(); }
    if (data.logKind) return openEditor(null, { kind: data.logKind, experienced_on: state.selectedWeek === weekStart() ? localDate() : state.selectedWeek });
    if (data.fitnessDate) return openEditor(entries.find(e => e.kind === 'fitness' && e.experienced_on === data.fitnessDate) || null, { kind: 'fitness', title: '俯卧撑', creator: '俯卧撑', experienced_on: data.fitnessDate, metadata: { count: 0, unit: '次' } });
    if (data.reflect) return openEditor(entries.find(e => e.kind === 'reflection' && e.experienced_on === data.reflect) || null, { kind: 'reflection', title: `${data.reflect} 这一周`, experienced_on: data.reflect });
    if (data.month) { const date = new Date(`${state.month}-01T12:00:00`); date.setMonth(date.getMonth() + Number(data.month)); state.month = localDate(date).slice(0, 7); return render(); }
    if (data.episode) {
      button.disabled = true;
      const entry = entries.find(e => e.id === data.episode);
      const episode = (Number(entry.metadata?.episode) || 0) + Number(data.delta);
      const payload = normalizeEntry({ ...entry, metadata: { ...entry.metadata, episode }, status: entry.metadata?.episodes && episode >= entry.metadata.episodes ? 'done' : 'doing' });
      await store.saveEntry(payload, { id: entry.id, oldPhotoPath: entry.photo_path });
      await refreshData(); return;
    }
    if (data.action === 'add') openEditor();
    if (data.action === 'profile') openProfile();
    if (data.action === 'signature') openSignatures();
    if (data.action === 'account') showAccount();
    if (data.action === 'discover') await openDiscover();
    if (data.action === 'back') goBack();
    if (data.action === 'filters') { state.filtersOpen = !state.filtersOpen; render(); }
    if (data.action === 'reset-filters') { resetFilters(); render(); }
    if (data.action === 'reload') await refreshData();
  } catch (error) { toast(error.message || '操作没有完成，请重试。'); button.disabled = false; }
});

function showDetail(entry) {
  if (!entry) return;
  disposeGallery();
  const meta = entry.metadata || {};
  const extra = entry.kind === 'series' ? `已看 ${Number(meta.episode) || 0} / ${Number(meta.episodes) || '待定'} 集` : entry.kind === 'fitness' ? `${Number(meta.count) || 0} ${esc(meta.unit || '次')}` : entry.kind === 'game' ? `${esc(meta.character || entry.creator)} · ${meta.result === 'victory' ? '胜利' : '失败'}<br>进阶 ${Number(meta.ascension) || 0} · 第 ${Number(meta.floor) || 0} 层 · ${Number(meta.duration) || 0} 分钟${meta.reason ? `<br>复盘：${esc(meta.reason)}` : ''}` : entry.kind === 'place' ? `${esc(meta.country || '')} ${esc(meta.city || '')}${Number.isFinite(meta.latitude) ? `<br>纬度 ${meta.latitude}° · 经度 ${meta.longitude}°` : ''}` : '';
  $('#detail-content').innerHTML = `<div class="detail-layout"><div class="detail-art">${entry.kind === 'place' && entry.metadata?.media?.length ? galleryHTML(entry.metadata.media) || artwork(entry) : artwork(entry)}</div><div class="detail-copy"><p class="eyebrow">${esc(KINDS[entry.kind].name)} · ${esc(STATUSES[entry.status] || '')}${entry.favorite ? ' · ♥ 我的最爱' : ''}</p><h2 id="detail-title">${esc(entry.title)}</h2><p class="detail-creator">${esc(entry.creator)}</p>${entry.kind === 'music' ? `<p>${esc(meta.album || '')}</p>${safeURL(meta.audio_url) ? `<audio controls preload="metadata" src="${esc(safeURL(meta.audio_url))}" aria-label="播放${esc(entry.title)}"></audio><p class="music-playback-error" hidden>音频无法播放，请检查文件链接或换用 MP3 格式。</p>` : '<p>尚未上传音乐文件。</p>'}` : ''}<p class="detail-rating" aria-label="${entry.rating || 0} 星">${stars(entry.rating) || '尚未评分'}</p><p class="detail-date">${esc(entry.experienced_on || '日期待补充')}</p>${extra ? `<p class="detail-extra">${extra}</p>` : ''}<p class="detail-notes">${esc(entry.notes || '还没有留下感想。')}</p>${safeURL(entry.source_url) ? `<a class="source-link" href="${esc(safeURL(entry.source_url))}" target="_blank" rel="noopener noreferrer">查看来源页面 ↗</a>` : ''}<div class="detail-actions"><button class="button button-orange" id="edit-entry">编辑记录</button><button class="text-link" id="delete-entry">移出收藏</button></div></div></div>`;
  disposeGallery = mountGallery($('#detail-content'));
  $('#detail-content audio')?.addEventListener('error', () => { $('.music-playback-error').hidden = false; });
  $('#edit-entry').addEventListener('click', () => { $('#detail-dialog').close(); openEditor(entry); });
  $('#delete-entry').addEventListener('click', () => { deletingEntry = entry; $('#detail-dialog').close(); showDialog($('#confirm-dialog')); });
  showDialog($('#detail-dialog'));
}

function extraFields(kind, values = {}) {
  const field = (name, label, type = 'text', options = '') => `<label class="field">${label}<input name="meta_${name}" type="${type}" value="${esc(values[name] ?? '')}" ${options}></label>`;
  const select = (name, label, options) => `<label class="field">${label}<select name="meta_${name}">${options.map(([value, text]) => `<option value="${esc(value)}" ${values[name] === value ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  if (kind === 'music') return `<input type="hidden" name="meta_lyrics_offset" value="${Number(values.lyrics_offset) || 0}">${field('album', '专辑', 'text', 'maxlength="160"')}${field('audio_url', '音乐播放链接（上传后自动填写）', 'url', 'maxlength="2048" required')}<label class="field">歌词（选填，支持 LRC 时间轴或普通歌词）<textarea name="meta_lyrics" rows="5" maxlength="6000" placeholder="留空时自动搜索；填写后优先使用此歌词">${esc(values.lyrics || '')}</textarea><small>最多 6000 字且不超过 10 KB；也可在下方导入 LRC 文件。</small></label>`;
  if (kind === 'place') return `<div class="field-row">${field('country', '国家 / 地区', 'text', 'maxlength="80"')}${field('city', '城市', 'text', 'maxlength="80"')}</div><div class="field-row">${field('latitude', '纬度（选填）', 'number', 'min="-90" max="90" step="any" placeholder="例如 39.9042"')}${field('longitude', '经度（选填）', 'number', 'min="-180" max="180" step="any" placeholder="例如 116.4074"')}</div><p class="modal-intro">填写经纬度后，这段旅程会显示在地球上。</p>`;
  if (kind === 'series') return `<div class="field-row">${field('episode', '已看集数', 'number', 'min="0" max="100000" step="1"')}${field('episodes', '总集数', 'number', 'min="0" max="100000" step="1"')}</div>`;
  if (kind === 'fitness') return `<div class="field-row">${field('count', '次数', 'number', 'min="0" max="100000" step="1" required')}${field('unit', '单位', 'text', 'maxlength="10" placeholder="次"')}</div>`;
  if (kind === 'game') return `<div class="field-row">${select('character', '角色', CHARACTERS.map(c => [c, c]))}${select('result', '结果', [['victory', '胜利'], ['defeat', '失败']])}</div><div class="field-row">${field('ascension', '进阶等级', 'number', 'min="0" max="20" step="1"')}${field('floor', '到达层数', 'number', 'min="0" max="999" step="1"')}</div><div class="field-row">${field('duration', '时长（分钟）', 'number', 'min="0" max="100000" step="1"')}${select('reason', '失败原因', [['', '不适用 / 未选择'], ...LOSS_REASONS.map(c => [c, c])])}</div>`;
  return '';
}

$('#detail-dialog').addEventListener('close', () => { const audio = $('#detail-content audio'); if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); } disposeGallery(); disposeGallery = () => {}; });
const travel = setupTravelEditor();
const music = setupMusicEditor();
document.addEventListener('travel-cover-changed', () => { pendingPhoto = null; pendingLocalPhoto = ''; removeExistingPhoto = true; });

const books = setupBookSearch({ onSelect(book) {
  const form = $('#entry-form');
  form.elements.title.value = book.title; form.elements.creator.value = book.author;
  if (!pendingPhoto && !editingEntry?.photo_path && !editingEntry?.local_photo) form.elements.image_url.value = book.cover;
  form.elements.source_url.value = book.source;
}, isDuplicate(id, provider) { return entries.some(entry => entry.kind === 'book' && entry.id !== editingEntry?.id && entry.metadata?.[provider === 'zlib' ? 'zlib_id' : 'weread_id'] === id); } });

const movies = setupMovieSearch({ onSelect(movie, media) {
  const form = $('#entry-form');
  form.elements.title.value = movie.title; form.elements.creator.value = movie.director;
  if (!pendingPhoto && !editingEntry?.photo_path && !editingEntry?.local_photo) form.elements.image_url.value = movie.poster;
  form.elements.source_url.value = movie.source;
  if (media === 'tv' && Number.isInteger(movie.episodes) && movie.episodes >= Number(form.elements.meta_episode.value || 0)) form.elements.meta_episodes.value = movie.episodes;
}, isDuplicate(id, media) { return entries.some(entry => entry.kind === (media === 'tv' ? 'series' : 'film') && entry.id !== editingEntry?.id && entry.metadata?.tmdb_id === id); } });

function updateEditorKind(values = {}) {
  const form = $('#entry-form');
  const kind = form.elements.kind.value;
  books.reset(kind === 'book', editingEntry?.metadata || {}, Boolean(editingEntry));
  movies.reset(['film', 'series'].includes(kind), editingEntry?.metadata || {}, Boolean(editingEntry), kind);
  $('#creator-label').textContent = KINDS[kind].creator;
  $('#image-field-label').textContent = kind === 'place' ? '封面链接' : '封面 / 照片链接';
  $('#entry-extra-fields').innerHTML = extraFields(kind, values);
  travel.reset(kind === 'place', values);
  music.reset(kind === 'music');
  const simple = ['fitness', 'reflection', 'game'].includes(kind);
  for (const field of ['image_url', 'source_url']) form.elements[field].closest('.field').hidden = simple || kind === 'place' || kind === 'music' && field === 'image_url';
  form.querySelector('.upload-row').hidden = simple || kind === 'place' || kind === 'music';
  if (kind === 'place') form.elements.source_url.closest('.field').hidden = true;
  form.elements.rating.closest('.field').hidden = ['memory', 'note', 'fitness', 'reflection', 'game'].includes(kind);
  form.elements.status.closest('.field').hidden = ['memory', 'note', 'fitness', 'reflection', 'game'].includes(kind);
  form.querySelector('.favorite-check').hidden = simple;
}

function openEditor(entry = null, preset = {}) {
  if (loadError) return toast('请先重新加载收藏，再进行修改。');
  editingEntry = entry; pendingPhoto = null; pendingLocalPhoto = ''; removeExistingPhoto = false;
  const form = $('#entry-form'); form.reset();
  $('#entry-error').textContent = ''; $('#photo-upload').value = '';
  $('#editor-title').textContent = entry ? '编辑记录' : '添加记录';
  const defaults = { kind: state.page === 'momentum' ? 'book' : SECTIONS[state.page].kind || 'book', experienced_on: localDate(), status: 'done', rating: 0, title: '', creator: '', ...preset };
  if (defaults.kind === 'game' && !defaults.title) defaults.title = '一次攀登';
  if (defaults.kind === 'fitness' && !defaults.title) Object.assign(defaults, { title: '俯卧撑', creator: '俯卧撑' });
  const data = entry || defaults;
  for (const key of ['id', 'kind', 'title', 'creator', 'experienced_on', 'status', 'rating', 'image_url', 'source_url', 'notes']) form.elements[key].value = data[key] ?? '';
  form.elements.favorite.checked = Boolean(data.favorite);
  updateEditorKind(data.metadata || {});
  const hasPhoto = Boolean(entry?.photo_path || entry?.local_photo);
  $('#upload-label').textContent = hasPhoto ? '已保存自己的照片' : 'JPG / PNG / WebP，最大 8 MB';
  $('#remove-photo').hidden = !hasPhoto;
  $('#editor-delete').hidden = !entry;
  showDialog($('#editor-dialog'));
}
$('#add-button').addEventListener('click', () => openEditor());
$('#entry-kind').addEventListener('change', () => updateEditorKind());
$('#editor-delete').addEventListener('click', () => {
  if (!editingEntry) return;
  deletingEntry = editingEntry; $('#editor-dialog').close(); showDialog($('#confirm-dialog'));
});

$('#photo-upload').addEventListener('change', async event => {
  const file = event.target.files?.[0]; if (!file) return;
  $('#save-button').disabled = true; $('#upload-label').textContent = '正在准备照片…';
  try {
    const identity = store.currentUser()?.id || null;
    const editor = editingEntry;
    const { blob } = await preparePhoto(file);
    $('#upload-label').textContent = '正在上传并获取封面地址…';
    const body = new FormData(); body.append('file', blob, 'cover.jpg');
    const { data: sessionData, error: sessionError } = await store.getClient().auth.getSession();
    if (sessionError || !sessionData.session) throw new Error('请先登录一起学英语。');
    const response = await fetch('/.netlify/functions/shiguang-upload-cover', { method: 'POST', headers: { Authorization: `Bearer ${sessionData.session.access_token}`, apikey: (await import('../config.js')).APP_CONFIG.supabasePublishableKey }, body, signal: AbortSignal.timeout(35000) });
    const result = await response.json();
    if (!response.ok || !safeURL(result.url)) throw new Error(result.error || '上传未成功，请重试。');
    if (identity !== (store.currentUser()?.id || null) || editingEntry !== editor || !$('#editor-dialog').open || $('#photo-upload').files?.[0] !== file) return;
    pendingPhoto = null; pendingLocalPhoto = ''; removeExistingPhoto = true;
    $('#entry-form').elements.image_url.value = result.url;
    $('#upload-label').textContent = '上传成功 · 封面地址已自动填写';
    $('#remove-photo').hidden = false; $('#entry-error').textContent = '';
  } catch (error) { $('#entry-error').textContent = error.message; $('#upload-label').textContent = '未选择新照片'; }
  finally { $('#save-button').disabled = false; }
});
$('#remove-photo').addEventListener('click', () => {
  pendingPhoto = null; pendingLocalPhoto = ''; removeExistingPhoto = true; $('#photo-upload').value = '';
  $('#entry-form').elements.image_url.value = ''; $('#upload-label').textContent = '保存后移除照片'; $('#remove-photo').hidden = true;
});

$('#entry-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = $('#save-button'); if (button.disabled) return;
  const identity = store.currentUser()?.id || null;
  button.disabled = true; $('#entry-error').textContent = '';
  try {
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    fields.favorite = event.currentTarget.elements.favorite.checked;
    fields.metadata = Object.fromEntries(Object.entries(fields).filter(([key]) => key.startsWith('meta_')).map(([key, value]) => [key.slice(5), value]));
    if (fields.kind === 'film' || fields.kind === 'series') fields.metadata = { ...movies.metadata(), ...fields.metadata };
    if (fields.kind === 'book') fields.metadata = books.metadata();
    if (fields.kind === 'place') {
      if (travel.busy()) throw new Error('请等待媒体上传完成再保存。');
      fields.metadata = { ...fields.metadata, ...travel.metadata() };
      if (!fields.image_url) fields.image_url = fields.metadata.media.find(item => item.type === 'image')?.url || '';
    }
    if (fields.kind === 'music' && music.busy()) throw new Error('请等待音乐上传完成。');
    const payload = normalizeEntry(fields);
    await store.saveEntry(payload, { id: editingEntry?.id, photoBlob: pendingPhoto, oldPhotoPath: editingEntry?.photo_path, removePhoto: removeExistingPhoto, localPhoto: pendingLocalPhoto });
    if (identity !== (store.currentUser()?.id || null)) return;
    $('#editor-dialog').close(); resetFilters();
    const destination = { book: 'library', film: 'theatre', place: 'globe', series: 'couch', memory: 'memory', note: 'memory', fitness: 'fitness', reflection: 'momentum', game: 'sts2', music: 'music' }[payload.kind];
    if (state.page !== 'momentum' && destination !== state.page) navigate(destination, destination === 'fitness' ? 'progress' : '');
    await refreshData(); toast(store.currentUser() ? '已保存到账户。' : '已保存在这台设备。');
  } catch (error) { $('#entry-error').textContent = error.message || '保存失败，请重试。'; }
  finally { button.disabled = false; }
});

$('#confirm-delete').addEventListener('click', async event => {
  if (!deletingEntry || event.currentTarget.disabled) return;
  const button = event.currentTarget; button.disabled = true;
  try { await store.deleteEntry(deletingEntry); $('#confirm-dialog').close(); deletingEntry = null; await refreshData(); toast('已移出收藏。'); }
  catch (error) { toast(error.message); }
  finally { button.disabled = false; }
});

function openProfile() {
  const form = $('#profile-editor'); form.reset();
  for (const key of ['display_name', 'handle', 'bio', 'location', 'avatar_url', 'banner_url']) form.elements[key].value = profile[key] || '';
  form.elements.discoverable.checked = Boolean(profile.discoverable);
  form.elements.discoverable.disabled = !store.currentUser();
  $('#profile-error').textContent = ''; showDialog($('#profile-dialog'));
}

$('#profile-editor').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('[type=submit]'); if (button.disabled) return;
  button.disabled = true; $('#profile-error').textContent = '';
  const identity = store.currentUser()?.id || null;
  try {
    const values = Object.fromEntries(new FormData(form)); values.discoverable = form.elements.discoverable.checked;
    const photos = {};
    for (const slot of ['avatar', 'banner']) { const file = form.elements[`${slot}_file`].files?.[0]; if (file) photos[slot] = await preparePhoto(file); }
    if (identity !== (store.currentUser()?.id || null)) throw new Error('账户已切换，请重新打开资料编辑。');
    await store.saveProfile(values, { photos });
    if (identity !== (store.currentUser()?.id || null)) return;
    $('#profile-dialog').close(); await refreshData();
    history.replaceState(null, '', pathFor(profile, state.page, state.sub)); toast('个人资料已保存。');
  } catch (error) { $('#profile-error').textContent = error.message; }
  finally { button.disabled = false; }
});

function openSignatures(focusKind) {
  const labels = { place: '代表城市 / 旅程', book: '代表书籍', film: '代表电影', series: '代表剧集' };
  $('#signature-fields').innerHTML = Object.entries(labels).map(([kind, label]) => `<label class="field">${label}<select name="${kind}"><option value="">暂不选择</option>${entries.filter(e => e.kind === kind).map(e => `<option value="${esc(e.id)}" ${profile.signatures?.[kind] === e.id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select><small>${entries.some(e => e.kind === kind) ? '从你自己的收藏中选择' : '先到相应板块添加一条收藏，再回来选择'}</small></label>`).join('');
  $('#signature-error').textContent = ''; showDialog($('#signature-dialog'));
  if (focusKind) $('#signature-form').elements[focusKind].focus();
}
$('#signature-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true;
  try { await store.saveProfile({ ...profile, signatures: Object.fromEntries(new FormData(event.currentTarget)) }); $('#signature-dialog').close(); await refreshData(); toast('代表收藏已更新。'); }
  catch (error) { $('#signature-error').textContent = error.message; }
  finally { button.disabled = false; }
});

async function openDiscover() { $('#people-search').value = ''; showDialog($('#discover-dialog')); await renderPeople(); }
let people = [];
async function renderPeople() {
  const sequence = ++peopleSequence;
  $('#people-list').innerHTML = '<p class="people-empty">正在寻找同好…</p>';
  try {
    const data = await store.discoverPeople($('#people-search').value);
    if (sequence !== peopleSequence || !$('#discover-dialog').open) return;
    people = data;
    $('#people-list').innerHTML = data.length ? data.map(p => `<article class="person-row"><img src="${esc(safeURL(p.avatar_url) || '/shiguang/assets/reference/profile-default.png')}" alt="${esc(p.display_name)}的头像"><div><strong>${esc(p.display_name)}</strong><small>@${esc(p.handle || 'shiguang')} ${esc(p.location)}</small><p>${esc(p.bio)}</p></div><button class="button ${p.followed ? '' : 'button-orange'}" data-follow="${esc(p.id)}">${p.followed ? '已关注' : '关注'}</button></article>`).join('') : `<div class="people-empty">${icon('users')}<p>${store.currentUser() ? '还没有找到已开启资料发现的用户。' : '登录后，可以发现主动公开资料的同好。'}</p><p>每个人的收藏内容仍保持私密。</p>${store.currentUser() ? '<button class="text-link" id="discovery-settings">设置我的资料发现</button>' : '<button class="text-link" id="discovery-login">去登录</button>'}</div>`;
    $('#discovery-settings')?.addEventListener('click', () => { $('#discover-dialog').close(); openProfile(); });
    $('#discovery-login')?.addEventListener('click', () => { $('#discover-dialog').close(); showAccount(); });
  } catch (error) { if (sequence === peopleSequence) $('#people-list').innerHTML = `<p class="people-empty">${esc(error.message)}</p>`; }
}
$('#people-search').addEventListener('input', renderPeople);
$('#people-list').addEventListener('click', async event => {
  const button = event.target.closest('[data-follow]'); if (!button || button.disabled) return;
  button.disabled = true;
  try { const person = people.find(p => p.id === button.dataset.follow); await store.followPerson(person.id, !person.followed); await renderPeople(); await refreshData(); }
  catch (error) { toast(error.message); button.disabled = false; }
});

$('#export-button').addEventListener('click', () => {
  try {
  const records = entries.map(({ signed_photo, ...entry }) => entry);
  const { signed_avatar, signed_banner, ...savedProfile } = profile;
  const raw = loadError && !store.currentUser() ? localStorage.getItem('shiguang.archive.v1') : null;
  if (loadError && store.currentUser()) { toast('收藏尚未加载成功，请重新加载后再导出。'); return; }
  const payload = raw || JSON.stringify({ format: 'shiguang-archive', version: 2, exported_at: new Date().toISOString(), profile: savedProfile, entries: records }, null, 2);
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([payload], { type: 'application/json;charset=utf-8' }));
  link.download = `拾光馆-${localDate()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast('收藏已导出，账户照片请另存原图。');
  } catch { toast('暂时无法导出，请重试。'); }
});
$('#about-button').addEventListener('click', () => showDialog($('#about-dialog')));
const showAccount = setupAccounts({ getEntries: () => entries, toast, showDialog, openEditor, openProfile, navigate });
$('#account-button').addEventListener('click', () => showAccount());

async function start() {
  try {
    await store.initialize(async (event, user) => {
      if (!user) { entries = []; profile = { ...store.DEFAULT_PROFILE }; refreshSequence++; location.replace('/?shiguangLogin=1#/home'); return; }
      const identityChanged = (user?.id || null) !== activeUserId;
      if (identityChanged) {
        musicLibrary.reset();
        activeUserId = user?.id || null; refreshSequence++; peopleSequence++;
        entries = []; profile = { ...store.DEFAULT_PROFILE }; social = { followers: 0, following: 0 }; loadError = false;
        $$('dialog[open]').forEach(dialog => dialog.close()); resetFilters(); render();
      }
      if (identityChanged || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') await refreshData();
      if (event === 'PASSWORD_RECOVERY') await showAccount('recovery');
    });
    if (!store.currentUser()) { location.replace('/?shiguangLogin=1#/home'); return; }
    if (activeUserId !== store.currentUser().id) {
      activeUserId = store.currentUser().id; entries = []; profile = { ...store.DEFAULT_PROFILE }; resetFilters(); await refreshData();
    }
    route();
  } catch (error) { $('#app').textContent = '账户服务暂时无法连接，请返回一起学英语重新登录。'; toast(error.message); }
}
start();
