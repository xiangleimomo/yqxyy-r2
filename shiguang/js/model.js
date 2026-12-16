import { simplified } from './chinese.js';
import { normalizeTravelMedia } from './travel-media.js';
export const KINDS = {
  music: { name: '音乐', en: 'MUSIC', creator: '歌手 / 艺术家' },
  book: { name: '书籍', en: 'BOOK', creator: '作者' },
  film: { name: '电影', en: 'FILM', creator: '导演' },
  place: { name: '旅行', en: 'TRIP', creator: '城市 / 国家' },
  series: { name: '剧集', en: 'SERIES', creator: '主创 / 出品' },
  memory: { name: '日记', en: 'DIARY', creator: '地点 / 心情' },
  note: { name: '随笔', en: 'NOTE', creator: '标签' },
  fitness: { name: '运动', en: 'FITNESS', creator: '运动项目' },
  reflection: { name: '周回顾', en: 'REFLECTION', creator: '本周关键词' },
  game: { name: 'STS2 对局', en: 'STS2', creator: '角色' }
};
export const STATUSES = { done: '已完成', doing: '进行中', wishlist: '心愿单' };

export function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function safeURL(value, { allowData = false } = {}) {
  if (!value) return '';
  if (allowData && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function validDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function normalizeEntry(input) {
  const title = String(input.title || '').trim();
  if (!title || title.length > 160) throw new Error('请填写名称，最多 160 个字。');
  if (!Object.hasOwn(KINDS, input.kind)) throw new Error('请选择有效的收藏类型。');
  const creator = String(input.creator || '').trim();
  const notes = String(input.notes || '').trim();
  if (creator.length > 120 || notes.length > 5000) throw new Error('内容有点长，请缩短后再保存。');
  const rating = Number(input.rating || 0);
  if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw new Error('请选择 0 到 5 星的评分。');
  if (!Object.hasOwn(STATUSES, input.status)) throw new Error('请选择收藏状态。');
  const experienced_on = input.experienced_on || null;
  if (!validDate(experienced_on)) throw new Error('请填写有效的日期。');
  for (const field of ['image_url', 'source_url']) {
    if (input[field] && (!safeURL(input[field]) || input[field].length > 2048)) throw new Error('图片和来源链接请使用有效的 https:// 地址。');
  }
  const result = { kind: input.kind, title, creator, notes, rating, status: input.status, experienced_on, image_url: safeURL(input.image_url), source_url: safeURL(input.source_url), favorite: Boolean(input.favorite) };
  if (input.metadata !== undefined) result.metadata = normalizeMetadata(input.kind, input.metadata);
  if (input.kind === 'music') { result.title = simplified(result.title); result.creator = simplified(result.creator); }
  return result;
}

export function normalizeMetadata(kind, input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('记录详情格式不正确。');
  const result = {};
  const number = (key, min, max, integer = false) => {
    if (input[key] === '' || input[key] === undefined || input[key] === null) return;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) throw new Error('请检查记录详情中的数字范围。');
    result[key] = value;
  };
  const text = (key, max = 80) => {
    if (input[key] === undefined) return;
    const value = String(input[key]).trim();
    if (value.length > max) throw new Error('记录详情的文字过长。');
    result[key] = value;
  };
  if (kind === 'music') {
    text('album', 160); text('audio_url', 2048); text('lyrics', 6000); number('lyrics_offset', -600, 600);
    if (result.album) result.album = simplified(result.album);
    if (result.lyrics) result.lyrics = simplified(result.lyrics);
    if (new TextEncoder().encode(result.lyrics || '').length > 10000) throw new Error('歌词过长，请保留 10 KB 以内的歌词内容。');
    if (input.music_type !== undefined) { if (!['track', 'playlist'].includes(input.music_type)) throw new Error('音乐类型无效。'); result.music_type = input.music_type; }
    if (input.track_ids !== undefined) {
      if (!Array.isArray(input.track_ids) || input.track_ids.length > 200 || input.track_ids.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id))) throw new Error('每个歌单最多 200 首歌曲。');
      result.track_ids = [...new Set(input.track_ids)];
    }
    if (result.audio_url && !safeURL(result.audio_url)) throw new Error('音乐地址请使用 HTTPS 链接。');
  }
  if (kind === 'book') {
    text('weread_id', 20); text('zlib_id', 20); text('publisher', 120);
    if ((result.weread_id && !/^\d{1,20}$/.test(result.weread_id)) || (result.zlib_id && !/^\d{1,20}$/.test(result.zlib_id))) throw new Error('图书来源编号无效。');
  }
  if (kind === 'film' || kind === 'series') {
    number('tmdb_id', 1, 2147483647, true); text('release_date', 10); text('original_title', 160);
    if (result.release_date && !validDate(result.release_date)) throw new Error('电影上映日期无效。');
  }
  if (kind === 'place') {
    number('latitude', -90, 90); number('longitude', -180, 180);
    if (('latitude' in result) !== ('longitude' in result)) throw new Error('请同时填写经度和纬度。');
    text('city'); text('country');
    if (input.media !== undefined) result.media = normalizeTravelMedia(input.media);
    text('xhs_note_id', 24);
    if (result.xhs_note_id && !/^[a-f0-9]{24}$/i.test(result.xhs_note_id)) throw new Error('小红书笔记编号无效。');
  }
  if (kind === 'series') {
    number('episode', 0, 100000, true); number('episodes', 0, 100000, true);
    if (result.episodes && result.episode > result.episodes) throw new Error('已看集数不能超过总集数。');
  }
  if (kind === 'fitness') { number('count', 0, 100000, true); text('unit', 10); }
  if (kind === 'game') {
    text('character', 30); text('reason', 80); text('result', 10);
    if (result.result && !['victory', 'defeat'].includes(result.result)) throw new Error('请选择胜利或失败。');
    number('ascension', 0, 20, true); number('floor', 0, 999, true); number('duration', 0, 100000, true);
  }
  return result;
}

export function normalizeProfile(input = {}) {
  const display_name = String(input.display_name || '').trim();
  const bio = String(input.bio || '').trim();
  const location = String(input.location || '').trim();
  const handle = String(input.handle || '').trim().toLowerCase() || null;
  if (!display_name || display_name.length > 40 || bio.length > 240 || location.length > 80) throw new Error('请检查昵称、简介或所在地的长度。');
  if (handle && !/^[a-z0-9_][a-z0-9_-]{2,29}$/.test(handle)) throw new Error('用户名需为 3–30 位字母、数字、下划线或短横线。');
  const result = { display_name, bio, location, handle, discoverable: Boolean(input.discoverable) };
  for (const key of ['avatar_url', 'banner_url']) {
    if (input[key] && (!safeURL(input[key]) || input[key].length > 2048)) throw new Error('头像和封面请填写 HTTPS 图片地址。');
    result[key] = safeURL(input[key]);
  }
  if (input.signatures !== undefined) {
    result.signatures = {};
    for (const kind of ['place', 'book', 'film', 'series']) {
      const value = input.signatures?.[kind];
      if (typeof value === 'string' && value.length <= 80) result.signatures[kind] = value;
    }
  }
  return result;
}

// Local calendar dates are kept as dates, never shifted through UTC midnight.
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function weekStart(value = localDate()) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  return localDate(date);
}

export function shiftDate(value, days) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function fitnessStats(entries, today = localDate()) {
  const days = [...new Set(entries.filter(e => e.kind === 'fitness' && Number(e.metadata?.count) > 0 && e.experienced_on <= today).map(e => e.experienced_on))].filter(Boolean).sort();
  let best = 0, run = 0, previous = '';
  for (const day of days) { run = previous && shiftDate(previous, 1) === day ? run + 1 : 1; best = Math.max(best, run); previous = day; }
  const set = new Set(days);
  let cursor = set.has(today) ? today : shiftDate(today, -1), current = 0;
  while (set.has(cursor)) { current++; cursor = shiftDate(cursor, -1); }
  return { current, best, days };
}

export function filterEntries(entries, { kind = 'all', query = '', year = 'all', status = 'all', sort = 'recent' } = {}) {
  const needle = query.trim().toLocaleLowerCase();
  return entries.filter(entry => (kind === 'all' || entry.kind === kind)
    && (!needle || `${entry.title} ${entry.creator} ${entry.notes}`.toLocaleLowerCase().includes(needle))
    && (year === 'all' || entry.experienced_on?.slice(0, 4) === year)
    && (status === 'all' || entry.status === status))
    .sort((a, b) => {
      if (sort === 'rating') return (b.rating - a.rating) || b.created_at.localeCompare(a.created_at);
      if (sort === 'favorite') return Number(b.favorite) - Number(a.favorite) || b.created_at.localeCompare(a.created_at);
      if (sort === 'date') return (b.experienced_on || '').localeCompare(a.experienced_on || '') || b.created_at.localeCompare(a.created_at);
      return b.created_at.localeCompare(a.created_at);
    });
}

export function dateLabel(value) {
  return value ? value.replaceAll('-', '.') : '日期待补充';
}
