import { KINDS, STATUSES, escapeHTML as esc, safeURL, filterEntries, dateLabel, localDate, weekStart, shiftDate, fitnessStats } from './model.js';
import { icon } from './icons.js';

export const SECTIONS = {
  profile: { name: '个人主页', icon: 'profile' },
  globe: { name: '地球', icon: 'globe', kind: 'place', tabs: [['', '旅程', 'plane'], ['dashboard', '总览', 'grid'], ['city', '城市', 'city'], ['place', '地点', 'pin'], ['map', '地球', 'globe']] },
  library: { name: '图书馆', icon: 'book', kind: 'book', tabs: [['', '书籍', 'book'], ['dashboard', '统计', 'grid']] },
  music: { name: '音乐', icon: 'music', kind: 'music', tabs: [['', '我的音乐', 'music'], ['table', '列表', 'table']] },
  couch: { name: '剧集', icon: 'series', kind: 'series', tabs: [['', '剧集', 'series'], ['tv-episode', '观看进度', 'table'], ['stats', '统计', 'chart']] },
  theatre: { name: '电影院', icon: 'film', kind: 'film', tabs: [['', '电影', 'film'], ['dashboard', '统计', 'grid'], ['tier', '排行', 'trophy'], ['table', '列表', 'table'], ['comparison', '对比', 'compare'], ['record', '观影记录', 'clock']] },
  memory: { name: '回忆', icon: 'memory', kind: 'memory', tabs: [['', '回忆', 'memory'], ['diary', '日记', 'note']] },
  momentum: { name: '每周成长', icon: 'momentum' },
  fitness: { name: '运动追踪', icon: 'tracker', kind: 'fitness', tabs: [['progress', '运动', 'tracker']] },
  sts2: { name: 'STS2', icon: 'game', kind: 'game' }
};

export function pathFor(profile, section = 'profile', sub = '') {
  return `/shiguang/${profile.handle || 'me'}/${section}${sub ? `/${sub}` : ''}`;
}

export function profileImage(profile, slot = 'avatar') {
  return safeURL(profile[`signed_${slot}`]) || safeURL(profile[`${slot}_local`], { allowData: true }) || safeURL(profile[`${slot}_url`]) || `/shiguang/assets/reference/profile-${slot === 'avatar' ? 'default' : 'banner'}.png`;
}

export function navigation(profile, page) {
  return Object.entries(SECTIONS).map(([key, section]) => `<a href="${pathFor(profile, key, key === 'fitness' ? 'progress' : '')}" data-route class="nav-link ${key === page ? 'active' : ''}" ${key === page ? 'aria-current="page"' : ''}>${icon(section.icon)}<span>${section.name}</span></a>`).join('');
}

export function artwork(entry) {
  const photo = safeURL(entry.signed_photo) || safeURL(entry.local_photo, { allowData: true });
  const src = entry.kind === 'place' ? safeURL(entry.image_url) || photo : photo || safeURL(entry.image_url);
  return src ? `<img class="cover-image" src="${esc(src)}" alt="${esc(entry.title)}的${entry.kind === 'place' ? '照片' : '封面'}" loading="lazy" referrerpolicy="no-referrer" data-entry-image="${esc(entry.id)}">` : fallback(entry);
}

export function fallback(entry) {
  return `<div class="cover-fallback ${esc(entry.kind)}-cover"><span>${esc(KINDS[entry.kind]?.name || '收藏')}</span>${icon(SECTIONS[({ book: 'library', film: 'theatre', place: 'globe', series: 'couch', game: 'sts2', music: 'music' })[entry.kind]]?.icon || 'memory')}<strong>${esc(entry.title)}</strong><small>${esc(entry.creator)}</small></div>`;
}

export function stars(rating) {
  const value = Math.min(5, Math.max(0, Number(rating) || 0));
  return value ? '★'.repeat(Math.floor(value)) + '☆'.repeat(5 - Math.floor(value)) : '';
}

export function card(entry) {
  return `<article class="collection-card ${esc(entry.kind)}-card"><button class="card-open" data-open="${esc(entry.id)}" aria-label="查看${esc(entry.title)}"><div class="card-art">${artwork(entry)}<div class="card-caption"><h3>${esc(entry.title)}</h3><p>${icon('calendar')}${entry.experienced_on ? esc(dateLabel(entry.experienced_on)) : '日期待补充'}</p>${entry.rating ? `<span class="card-rating" aria-label="${entry.rating} 星">${stars(entry.rating)}</span>` : ''}${entry.kind === 'series' ? `<span class="episode-label">已看 ${Number(entry.metadata?.episode) || 0}${entry.metadata?.episodes ? ` / ${Number(entry.metadata.episodes)}` : ''} 集</span>` : ''}</div>${entry.status !== 'done' ? `<span class="card-status">${esc(STATUSES[entry.status])}</span>` : ''}</div></button><button class="card-favorite ${entry.favorite ? 'is-favorite' : ''}" data-favorite="${esc(entry.id)}" aria-label="${entry.favorite ? '取消最爱' : '加入最爱'}：${esc(entry.title)}" aria-pressed="${Boolean(entry.favorite)}">${icon('heart')}</button></article>`;
}

function subnav(context) {
  const { page, sub, profile } = context;
  return `<nav class="section-nav" aria-label="${SECTIONS[page].name}二级导航">${(SECTIONS[page].tabs || []).map(([key, label, symbol]) => `<a href="${pathFor(profile, page, key)}" data-route class="${sub === key || page === 'fitness' && !sub ? 'active' : ''}" ${sub === key ? 'aria-current="page"' : ''}>${icon(symbol)}${label}</a>`).join('')}</nav>`;
}

function profilePage({ profile, entries, social, user }) {
  const labels = { place: ['城市', '选择城市'], book: ['书籍', '选择书籍'], film: ['电影', '选择电影'], series: ['剧集', '选择剧集'] };
  return `<section class="profile-hero"><img class="profile-banner" src="${esc(profileImage(profile, 'banner'))}" alt="我的个人主页封面"><div class="banner-shade"></div><div class="banner-actions"><button class="round-button" data-action="back" aria-label="返回上一页">${icon('back')}</button><div><button class="round-button" data-action="discover" aria-label="发现同好">${icon('search')}</button><button class="round-button" data-action="account" aria-label="账户设置">${icon('more')}</button><button class="round-button" data-action="profile" aria-label="编辑个人资料">${icon('edit')}</button></div></div></section>
    <section class="profile-content"><div class="profile-heading"><button class="profile-avatar" data-action="signature" aria-label="设置代表收藏"><img src="${esc(profileImage(profile))}" alt="${esc(profile.display_name)}的头像"></button><div><h1>${esc(profile.display_name)}<span class="accent">${icon('memory')}</span></h1><p class="profile-handle">@${esc(profile.handle || (user ? `shiguang_${user.id.slice(0, 6)}` : 'shiguang'))}</p></div></div><p class="profile-bio">${esc(profile.bio || '一路收藏美好的瞬间、故事和风景。')}</p><div class="profile-meta"><button data-action="discover">${icon('users')}<b>${social.followers}</b> 位关注者</button><span>·</span><button data-action="discover">${icon('users')}<b>${social.following}</b> 位关注</button><span>·</span><span>${icon('pin')}${esc(profile.location || '未设置所在地')}</span></div><h2 class="signature-heading">代表我的喜欢 <span class="accent">✦</span></h2><div class="signature-grid">${Object.entries(labels).map(([kind, [label, placeholder]]) => {
      const entry = entries.find(item => item.id === profile.signatures?.[kind] && item.kind === kind);
      return `<button class="signature-card ${entry ? 'has-selection' : ''}" data-signature="${kind}" aria-label="${label}：${esc(entry?.title || placeholder)}">${entry ? artwork(entry) : '<span class="signature-nebula" aria-hidden="true"></span>'}<span class="signature-shade"></span><span class="signature-caption"><small>${label}</small><strong>${esc(entry?.title || placeholder)}</strong></span>${icon('edit', 'signature-edit')}</button>`;
    }).join('')}</div></section>`;
}

function toolbar(context, placeholder) {
  return `<div class="catalog-toolbar"><label class="search-box">${icon('search')}<input type="search" id="search-input" aria-label="搜索收藏" placeholder="${placeholder}" value="${esc(context.query)}"></label><button class="filter-button ${context.filtersOpen ? 'active' : ''}" data-action="filters" aria-expanded="${Boolean(context.filtersOpen)}">${icon('filter')}筛选</button></div>${context.filtersOpen ? filtersPanel(context) : ''}`;
}

function filtersPanel(context) {
  const years = [...new Set(context.entries.map(e => e.experienced_on?.slice(0, 4)).filter(Boolean))].sort().reverse();
  return `<div class="filter-panel"><label>年份<select id="year-filter"><option value="all">全部年份</option>${years.map(y => `<option value="${y}" ${context.year === y ? 'selected' : ''}>${y} 年</option>`).join('')}</select></label><label>状态<select id="status-filter"><option value="all">全部状态</option>${Object.entries(STATUSES).map(([key, value]) => `<option value="${key}" ${context.status === key ? 'selected' : ''}>${value}</option>`).join('')}</select></label><label>排序<select id="sort-select">${[['date', '经历日期'], ['recent', '最近添加'], ['rating', '评分最高'], ['favorite', '我的最爱']].map(([key, value]) => `<option value="${key}" ${context.sort === key ? 'selected' : ''}>${value}</option>`).join('')}</select></label><button class="text-link" data-action="reset-filters">重置筛选</button></div>`;
}

const emptyStates = {
  music: ['music', '把喜欢的旋律，收藏在这里。', '上传一首音乐，留下陪伴过你的声音。', '添加第一首音乐'],
  book: ['book', '故事，还在等你翻开。', '从一本读过的书开始，把留在心里的句子收藏起来。', '添加第一本书'],
  film: ['film', '那部电影，值得被记住。', '记录一部让你喜欢、感动，或久久不能忘记的电影。', '添加第一部电影'],
  series: ['series', '你的沙发，还在等好故事。', '添加一部剧集，让下一次追剧有迹可循。', '添加第一部剧集'],
  place: ['globe', '那次旅行，值得在地图上留个位置。', '从一个去过的地方开始，慢慢收藏你的世界。', '添加第一段旅程'],
  memory: ['memory', '一个小小的瞬间，就够了。', '记下今天的一个细节，留给未来的自己。', '添加第一段回忆'],
  note: ['note', '让想法，有处安放。', '灵感、一句话，或一件突然想明白的小事。', '写下第一篇随笔']
};

function emptyState(kind, filtered = false) {
  const [symbol, title, description, action] = emptyStates[kind] || emptyStates.memory;
  const illustration = { place: 'travel-empty.webp', memory: 'memory-empty.webp', note: 'memory-empty.webp', film: 'film-empty.webp', series: 'series-empty.webp' }[kind];
  return `<div class="catalog-empty"><div class="empty-art ${illustration ? '' : 'drawn-empty'}">${illustration ? `<img src="/shiguang/assets/reference/${illustration}" alt="${kind === 'place' ? '旅行护照' : '回忆收藏盒'}插画">` : icon(symbol)}</div><h1>${filtered ? '换个线索，再找找。' : title}</h1><p>${filtered ? '没有找到符合条件的收藏，可以清除筛选后重试。' : description}</p><button class="empty-action" data-action="${filtered ? 'reset-filters' : 'add'}">${filtered ? '清除筛选' : action}${icon('arrow')}</button></div>`;
}

function catalogPage(context) {
  const { page, sub, entries } = context;
  let kind = SECTIONS[page].kind;
  let source = entries.filter(e => e.kind === kind || page === 'memory' && e.kind === 'note');
  if (page === 'memory') {
    if (sub === 'diary') source = source.filter(e => e.kind === 'memory');
    else if (context.memoryKind && context.memoryKind !== 'all') source = source.filter(e => e.kind === context.memoryKind);
  }
  const visible = filterEntries(source, { query: context.query, year: context.year, status: context.status, sort: context.sort });
  const placeholder = { music: '搜索歌名或歌手…', book: '搜索书名或作者…', film: '搜索电影…', series: '搜索剧集…', place: '搜索旅程、城市或国家…', memory: '搜索回忆…' }[kind];
  let body;
  if (['dashboard', 'stats'].includes(sub)) body = statsView(source, kind);
  else if (sub === 'tier') body = tierView(visible);
  else if (sub === 'table') body = tableView(visible);
  else if (sub === 'comparison') body = comparisonView(source, context);
  else if (sub === 'record' || sub === 'diary') body = recordView(visible, kind);
  else if (sub === 'tv-episode') body = episodeView(visible);
  else if (page === 'globe' && sub === 'map') body = globeView(visible);
  else if (page === 'globe' && sub === 'city') body = citiesView(visible);
  else body = groupedCards(visible, kind, Boolean(context.query || context.status !== 'all' || context.year !== 'all'));
  return `<div class="page-width catalog-page">${subnav(context)}${['dashboard', 'stats', 'comparison'].includes(sub) ? '' : toolbar(context, placeholder)}${page === 'memory' && !sub ? `<div class="chip-row" role="group" aria-label="回忆分类">${[['all', '全部'], ['memory', '日记'], ['note', '随笔']].map(([key, value]) => `<button class="chip ${context.memoryKind === key ? 'active' : ''}" data-memory-kind="${key}" aria-pressed="${context.memoryKind === key}">${icon(key === 'all' ? 'grid' : 'note')}${value}</button>`).join('')}</div>` : ''}<div id="catalog-results">${body}</div></div>`;
}

function groupedCards(entries, kind, filtered) {
  if (!entries.length) return emptyState(kind, filtered);
  const groups = new Map();
  for (const entry of entries) {
    const year = entry.experienced_on?.slice(0, 4) || '日期待补充';
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(entry);
  }
  return `<h1 class="catalog-count">${icon(KINDS[kind] ? ({ book: 'book', film: 'film', place: 'globe', series: 'series' })[kind] || 'memory' : 'memory')}${entries.length} ${kind === 'book' ? '本书在我的图书馆' : kind === 'film' ? '部电影在我的电影院' : kind === 'series' ? '部剧集在追剧清单' : kind === 'place' ? '段值得收藏的旅程' : '段珍藏的回忆'}</h1>${[...groups].map(([year, records]) => `<section class="year-group"><h2><span>${icon('book')}${esc(year)}${year.length === 4 ? ' 年' : ''} <small>(${records.length})</small></span></h2><div class="collection-grid ${['place', 'memory', 'note'].includes(kind) ? 'wide-grid' : ''}">${records.map(card).join('')}</div></section>`).join('')}`;
}

function metric(label, value, symbol = 'chart') {
  return `<article class="metric">${icon(symbol)}<span>${label}</span><strong>${esc(value)}</strong></article>`;
}

function statsView(entries, kind) {
  const done = entries.filter(e => e.status === 'done');
  const rated = entries.filter(e => e.rating > 0);
  const average = rated.length ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1) : '—';
  const months = Array.from({ length: 12 }, (_, index) => entries.filter(e => e.experienced_on?.startsWith(`${new Date().getFullYear()}-${String(index + 1).padStart(2, '0')}`)).length);
  const max = Math.max(1, ...months);
  const bars = months.map((value, index) => { const x = 30 + index * 51, height = value / max * 160; return `<rect x="${x}" y="${180 - height}" width="25" height="${Math.max(height, 2)}" rx="4"/><text x="${x + 12}" y="203" text-anchor="middle">${index + 1}月</text>${value ? `<text x="${x + 12}" y="${170 - height}" text-anchor="middle">${value}</text>` : ''}`; }).join('');
  return `<section class="stats-page"><div class="page-heading"><h1>${KINDS[kind].name}统计</h1><p>每一次记录，都是生活留下的轨迹。</p></div><div class="metrics-grid">${metric('全部记录', entries.length, 'grid')}${metric('已经完成', done.length, 'trophy')}${metric('平均评分', average, 'heart')}${metric('我的最爱', entries.filter(e => e.favorite).length, 'memory')}</div><section class="panel"><h2>${new Date().getFullYear()} 年记录</h2><svg class="activity-chart" viewBox="0 0 660 220" role="img" aria-label="每月记录数量">${bars}</svg></section><div class="stats-columns"><section class="panel"><h2>收藏状态</h2>${Object.entries(STATUSES).map(([key, name]) => `<div class="stat-row"><span>${name}</span><b>${entries.filter(e => e.status === key).length}</b></div>`).join('')}</section><section class="panel"><h2>评分分布</h2>${[5, 4, 3, 2, 1].map(value => `<div class="stat-row"><span class="stars">${stars(value)}</span><b>${entries.filter(e => e.rating === value).length}</b></div>`).join('')}</section></div></section>`;
}

function tierView(entries) {
  return `<section class="tier-page"><div class="page-heading"><h1>我的电影排行</h1><p>每一档，都是自己的偏爱。</p></div>${[[5, 'S', '挚爱'], [4, 'A', '很喜欢'], [3, 'B', '还不错'], [2, 'C', '一般'], [1, 'D', '不太喜欢'], [0, '—', '尚未评分']].map(([rating, rank, name]) => `<div class="tier-row tier-${rating}"><div class="tier-label"><strong>${rank}</strong><small>${name}</small></div><div class="tier-items">${entries.filter(e => e.rating === rating).map(e => `<button data-open="${esc(e.id)}" aria-label="查看${esc(e.title)}">${artwork(e)}<span>${esc(e.title)}</span></button>`).join('') || '<span class="muted">这一档还没有电影</span>'}</div></div>`).join('')}</section>`;
}

function tableView(entries) {
  return `<div class="table-scroll"><table class="data-table"><thead><tr><th>电影</th><th>导演</th><th>观看日期</th><th>我的评分</th><th>状态</th></tr></thead><tbody>${entries.map(e => `<tr><td><button data-open="${esc(e.id)}">${esc(e.title)}</button></td><td>${esc(e.creator)}</td><td>${esc(dateLabel(e.experienced_on))}</td><td class="stars">${stars(e.rating) || '—'}</td><td>${esc(STATUSES[e.status])}</td></tr>`).join('') || '<tr><td colspan="5">还没有电影记录，点击右下角 ＋ 添加。</td></tr>'}</tbody></table></div>`;
}

function comparisonView(entries, context) {
  return `<div class="page-heading"><h1>两部电影，放在一起看。</h1><p>重温你的评分、感受与观看记忆。</p></div><div class="comparison-grid">${[0, 1].map(index => {
    const entry = entries.find(e => e.id === context.compare[index]);
    return `<section class="panel"><label class="field">${index ? '另一部电影' : '选择一部电影'}<select data-compare="${index}"><option value="">请选择</option>${entries.map(e => `<option value="${esc(e.id)}" ${entry?.id === e.id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select></label>${entry ? `<div class="compare-art">${artwork(entry)}</div><h2>${esc(entry.title)}</h2><p class="muted">${esc(entry.creator)}</p><p class="stars">${stars(entry.rating) || '尚未评分'}</p><p>${esc(dateLabel(entry.experienced_on))}</p><p class="preserve-lines">${esc(entry.notes || '还没有写下感想。')}</p><button class="text-link" data-open="${esc(entry.id)}">查看详情 ${icon('arrow')}</button>` : '<div class="compare-placeholder">选择电影后，在这里回看。</div>'}</section>`;
  }).join('')}</div>`;
}

function recordView(entries, kind) {
  if (!entries.length) return emptyState(kind);
  return `<div class="record-list">${entries.map(e => `<article class="record-row"><time>${esc(dateLabel(e.experienced_on))}</time><button class="record-content" data-open="${esc(e.id)}"><h2>${esc(e.title)}</h2><span class="stars">${stars(e.rating)}</span><p>${esc(e.notes || e.creator || '尚未留下感想。')}</p>${e.image_url || e.signed_photo || e.local_photo ? `<div class="record-image">${artwork(e)}</div>` : ''}</button></article>`).join('')}</div>`;
}

function episodeView(entries) {
  if (!entries.length) return emptyState('series');
  return `<div class="episode-list">${entries.map(e => `<article class="panel episode-row"><button class="episode-cover" data-open="${esc(e.id)}">${artwork(e)}</button><div><h2>${esc(e.title)}</h2><p class="muted">${esc(e.creator)}</p><p>已看 ${Number(e.metadata?.episode) || 0} / ${Number(e.metadata?.episodes) || '待定'} 集</p><progress value="${Number(e.metadata?.episode) || 0}" max="${Number(e.metadata?.episodes) || Math.max(1, Number(e.metadata?.episode) || 0)}"></progress><div class="episode-controls"><button class="button" data-episode="${esc(e.id)}" data-delta="-1" ${(Number(e.metadata?.episode) || 0) <= 0 ? 'disabled' : ''}>− 一集</button><button class="button button-orange" data-episode="${esc(e.id)}" data-delta="1" ${e.metadata?.episodes && e.metadata?.episode >= e.metadata.episodes ? 'disabled' : ''}>＋ 看完一集</button></div></div></article>`).join('')}</div>`;
}

function citiesView(entries) {
  const cities = new Map();
  for (const e of entries) { const city = e.metadata?.city || e.creator || '待补充城市'; if (!cities.has(city)) cities.set(city, []); cities.get(city).push(e); }
  return `<div class="page-heading"><h1>走过的城市</h1><p>${cities.size} 座城市，${entries.length} 段回忆</p></div>${[...cities].map(([city, records]) => `<section class="year-group"><h2><span>${icon('city')}${esc(city)} (${records.length})</span></h2><div class="collection-grid wide-grid">${records.map(card).join('')}</div></section>`).join('') || emptyState('place')}`;
}

function globeView(entries) {
  return `<section class="globe-layout"><div class="globe-canvas-wrap"><canvas id="globe-canvas" aria-label="可拖动旋转的地球，使用左右方向键旋转，上下方向键缩放" tabindex="0"></canvas><div class="globe-controls"><button data-globe="in" aria-label="放大地球">＋</button><button data-globe="out" aria-label="缩小地球">−</button><button data-globe="reset" aria-label="重置地球视角">↺</button></div><span class="globe-caption">拖动旋转 · 滚轮缩放 · 橙色标记为已定位的足迹</span><span class="map-credit">陆地数据 © Natural Earth</span></div><aside class="visited-panel"><h1>去过的地方 <span>(${entries.length})</span></h1><p class="muted">我的世界，慢慢点亮。</p>${entries.map(e => `<button class="visited-place" data-globe-entry="${esc(e.id)}">${icon('pin')}<span><strong>${esc(e.title)}</strong><small>${esc(e.metadata?.city || e.creator || '')}</small><small>${Number.isFinite(e.metadata?.latitude) ? `${e.metadata.latitude}°, ${e.metadata.longitude}°` : '待补充经纬度'}</small></span></button>`).join('') || '<p class="muted">添加第一段旅程，开始点亮地球。</p>'}<button class="button button-orange" data-action="add">${icon('plus')}添加足迹</button></aside></section>`;
}

function momentumPage(context) {
  const { entries, selectedWeek } = context;
  const start = selectedWeek, end = shiftDate(start, 6);
  const inWeek = e => e.experienced_on >= start && e.experienced_on <= end;
  const books = entries.filter(e => e.kind === 'book' && e.status === 'done' && inWeek(e));
  const films = entries.filter(e => e.kind === 'film' && e.status === 'done' && inWeek(e));
  const fitness = entries.filter(e => e.kind === 'fitness' && inWeek(e) && Number(e.metadata?.count) > 0);
  const reflection = entries.find(e => e.kind === 'reflection' && e.experienced_on === start);
  let streak = 0;
  // Count only complete weeks, allowing the current week to still be in progress.
  let cursor = weekStart();
  for (let index = 0; index < 520; index++, cursor = shiftDate(cursor, -7)) {
    const weekRecords = entries.filter(e => e.experienced_on >= cursor && e.experienced_on <= shiftDate(cursor, 6));
    const complete = ['book', 'film'].every(kind => weekRecords.some(e => e.kind === kind && e.status === 'done')) && new Set(weekRecords.filter(e => e.kind === 'fitness' && Number(e.metadata?.count) > 0).map(e => e.experienced_on)).size === 7;
    if (complete) streak++; else if (index > 0) break;
  }
  return `<div class="momentum-page narrow-width"><div class="momentum-heading"><div><h1>每周成长 <span class="accent">✧</span></h1><p>过好值得回看的这一周。</p></div><div class="week-streak">${icon('fire')}<strong>${streak}</strong><small>连续完成周数</small></div></div><h2 class="eyebrow accent">过去几周</h2><div class="week-selector" role="group" aria-label="选择周">${Array.from({ length: 5 }, (_, i) => shiftDate(weekStart(), -i * 7)).map(date => `<button class="week-card ${start === date ? 'active' : ''}" data-week="${date}" aria-pressed="${start === date}"><strong>${date.slice(5).replace('-', '.')} — ${shiftDate(date, 6).slice(5).replace('-', '.')}</strong><small>${date === weekStart() ? '本周' : '回看这一周'}</small></button>`).join('')}</div><section class="story-folio"><h2>这一周的故事</h2><div class="story-pair">${[['book', '书籍', books], ['film', '电影', films]].map(([kind, label, records]) => `<button class="story-item ${kind}" data-log-kind="${kind}"><span>${icon(kind)}${label}<small>${Math.min(records.length, 1)} / 1</small></span><div class="story-cover">${records[0] ? artwork(records[0]) : `${icon(kind)}<small>${kind === 'book' ? '添加一本书' : '添加一部电影'}</small>`}</div><h3>记录 1 ${kind === 'book' ? '本书' : '部电影'}</h3><small>${records.length ? '本周已完成 ✓' : '还没有记录'}</small></button>`).join('')}</div><div class="story-fitness"><div><h3>${icon('tracker')} 每天动一动</h3><p>每一次坚持，都算数。</p></div><div class="week-dots">${weekDots(start, fitness)}</div><span>${new Set(fitness.map(e => e.experienced_on)).size} / 7 天</span></div></section><button class="reflection-card" data-reflect="${start}"><small>每周回顾</small><h2>这一周，什么让你觉得有意义？</h2><p>${esc(reflection?.notes || '给这一周留几句话。一个进步，一个瞬间，一点感激。')}</p><span>${reflection ? '编辑回顾' : '写下这一周'} ${icon('arrow')}</span></button></div>`;
}

function weekDots(start, records) {
  return Array.from({ length: 7 }, (_, i) => { const date = shiftDate(start, i); const count = records.filter(e => e.experienced_on === date).reduce((sum, e) => sum + (Number(e.metadata?.count) || 0), 0); return `<button class="week-dot ${count ? 'logged' : ''} ${date === localDate() ? 'today' : ''}" data-fitness-date="${date}" ${date > localDate() ? 'disabled' : ''} aria-label="${date}：${count} 次"><small>${['一', '二', '三', '四', '五', '六', '日'][i]}</small><span>${count ? '✓' : '−'}</span></button>`; }).join('');
}

function fitnessPage(context) {
  const { entries, month } = context;
  const { current, best, days } = fitnessStats(entries);
  const date = new Date(`${month}-01T12:00:00`);
  const year = date.getFullYear(), monthNum = date.getMonth() + 1;
  const firstOffset = (date.getDay() + 6) % 7;
  const length = new Date(year, monthNum, 0).getDate();
  const fitness = entries.filter(e => e.kind === 'fitness');
  const monthTotal = fitness.filter(e => e.experienced_on?.startsWith(month)).reduce((sum, e) => sum + (Number(e.metadata?.count) || 0), 0);
  return `${subnav(context)}<section class="fitness-hero"><img src="/shiguang/assets/reference/fitness-hero.webp" alt="蓝色暮光下延伸至山顶的灯光步道"><div class="narrow-width"><h1>运动</h1><p>${icon('momentum')} 动起来，找到自己的节奏。</p><a href="#month-calendar" class="month-jump">${monthNum} 月 ↓</a></div></section><div class="fitness-content narrow-width"><section class="fitness-summary"><div><h2>当前连续</h2><p><strong>${current}</strong> 天 <span class="fire-bubble">${icon('fire')}</span></p></div><div><p>${icon('trophy')}<span>最长连续<strong>${best} <small>天</small></strong></span></p><p>${icon('chart')}<span>本月累计<strong>${monthTotal} <small>次</small></strong></span></p></div></section><section class="weekly-rhythm"><div class="split-heading"><h2>每周节奏</h2><small>${fitnessStats(fitness.filter(e => e.experienced_on >= weekStart())).days.length} / 7 天已记录</small></div><div class="week-dots">${weekDots(weekStart(), fitness)}</div></section><section class="month-calendar" id="month-calendar"><div class="calendar-heading"><div><h2>${year} 年 ${monthNum} 月</h2><small>${days.filter(d => d.startsWith(month)).length} 天已记录</small></div><div><button class="round-button" data-month="-1" aria-label="上个月">${icon('back')}</button><button class="round-button" data-month="1" aria-label="下个月">${icon('next')}</button></div></div><div class="calendar-grid">${['一', '二', '三', '四', '五', '六', '日'].map(d => `<span class="weekday">周${d}</span>`).join('')}${'<span class="calendar-blank"></span>'.repeat(firstOffset)}${Array.from({ length }, (_, index) => { const day = `${month}-${String(index + 1).padStart(2, '0')}`; const count = fitness.filter(e => e.experienced_on === day).reduce((sum, e) => sum + (Number(e.metadata?.count) || 0), 0); return `<button class="calendar-day ${count ? 'logged' : ''} ${day === localDate() ? 'today' : ''}" data-fitness-date="${day}" ${day > localDate() ? 'disabled' : ''} aria-label="${day}，${count} 次运动"><span>${index + 1}</span>${count ? `<strong>${count}</strong>` : ''}</button>`; }).join('')}</div></section></div>`;
}

export const CHARACTERS = ['铁甲战士', '静默猎手', '故障机器人', '亡灵契约师', '摄政王'];
export const LOSS_REASONS = ['防御不足', '输出不足', '缺少消耗', '缺少群攻', '过牌不足', '能量不足', '其他'];

function gamePage(context) {
  const all = context.entries.filter(e => e.kind === 'game');
  const entries = all.filter(e => (!context.character || e.metadata?.character === context.character) && (!context.gameResult || e.metadata?.result === context.gameResult) && (!context.lossReason || e.metadata?.reason === context.lossReason));
  return `<div class="game-page page-width"><section class="game-hero"><div><p class="eyebrow accent">杀戮尖塔 2</p><h1>最近的攀登</h1><p>每一次挑战、胜利，以及从失败中学到的事。</p></div><svg viewBox="0 0 130 160" class="spire-art" aria-hidden="true"><path d="m64 8-24 44 18-5-24 46 20-4-29 55 80 10-29-66 18 7-25-48 15 5z"/><path d="m65 63 14 17-14 14-14-17z"/></svg></section><div class="run-content"><div class="game-filters"><label>角色<select id="character-filter"><option value="">全部角色</option>${CHARACTERS.map(c => `<option ${context.character === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>结果<select id="result-filter"><option value="">全部结果</option><option value="victory" ${context.gameResult === 'victory' ? 'selected' : ''}>胜利</option><option value="defeat" ${context.gameResult === 'defeat' ? 'selected' : ''}>失败</option></select></label><label>失败原因<select id="reason-filter"><option value="">全部原因</option>${LOSS_REASONS.map(c => `<option ${context.lossReason === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div><p class="eyebrow">攀登日志</p><h2>最近的挑战</h2>${entries.length ? `<div class="run-list">${entries.map(e => `<button class="run-row" data-open="${esc(e.id)}"><span class="run-icon">${icon('game')}</span><span><strong>${esc(e.metadata?.character || e.creator || e.title)}</strong><small>${esc(dateLabel(e.experienced_on))} · 进阶 ${Number(e.metadata?.ascension) || 0} · 第 ${Number(e.metadata?.floor) || 0} 层</small></span><span class="run-result ${e.metadata?.result === 'victory' ? 'victory' : ''}">${e.metadata?.result === 'victory' ? '胜利' : '失败'}</span></button>`).join('')}</div>` : `<div class="game-empty"><span>${icon('game')}</span><h3>${all.length ? '没有符合筛选的对局' : '下一次攀登，从这里开始'}</h3><p>${all.length ? '试试其他角色或结果。' : '当尖塔让你重新出发时，记下这一次的故事。'}</p><button class="text-link" data-action="add">记录一局 ${icon('arrow')}</button></div>`}</div></div>`;
}

export function renderPage(context) {
  let body;
  if (context.page === 'profile') body = profilePage(context);
  else if (context.page === 'music') body = '<div class="page-width" id="music-library"></div>';
  else if (context.page === 'momentum') body = momentumPage(context);
  else if (context.page === 'fitness') body = fitnessPage(context);
  else if (context.page === 'sts2') body = gamePage(context);
  else body = catalogPage(context);
  return `${context.loadError ? `<div class="load-error" role="alert">收藏暂时未能加载，原记录仍保留。<button data-action="reload">重新加载</button></div>` : ''}${body}`;
}
