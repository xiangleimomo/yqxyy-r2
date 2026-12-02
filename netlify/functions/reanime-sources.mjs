const ORIGIN = 'https://reanime.cz';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const positive = value => /^[1-9]\d{0,6}$/.test(String(value || '')) ? Number(value) : null;
const reply = (status, body) => new Response(JSON.stringify(body), {status, headers: {
  'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
}});

// SvelteKit's public page-data endpoint uses an indexed JSON graph, never executable JS.
export function pageData(body, key) {
  const node = body?.nodes?.find(node => Array.isArray(node?.data) && Object.hasOwn(node.data[0] || {}, key));
  if (!node || node.data.length > 100000) throw Error('Reanime 页面资料格式已变化');
  const values = node.data, memo = new Map();
  function read(index, depth = 0) {
    if (index === -1) return undefined;
    if (!Number.isInteger(index) || index < 0 || index >= values.length || depth > 64) throw Error('Reanime 页面资料无效');
    if (memo.has(index)) return memo.get(index);
    const value = values[index];
    if (value === null || typeof value !== 'object') return value;
    const result = Array.isArray(value) ? [] : Object.create(null);
    memo.set(index, result);
    if (Array.isArray(value)) {
      if (value.some(item => !Number.isInteger(item))) throw Error('Reanime 页面资料类型不受支持');
      for (const item of value) result.push(read(item, depth + 1));
    } else {
      for (const [name, item] of Object.entries(value)) result[name] = read(item, depth + 1);
    }
    return result;
  }
  return read(values[0][key]);
}

async function upstream(path) {
  const response = await fetch(new URL(path, ORIGIN), {
    headers: {Accept: 'application/json'}, redirect: 'error', signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw Error('Reanime 暂时无法访问（HTTP ' + response.status + '）');
  if (!/json/i.test(response.headers.get('content-type') || '')) throw Error('Reanime 返回了验证页面，请稍后重试');
  const reader = response.body.getReader(), chunks = []; let size = 0;
  try {
    while (true) {
      const {value, done} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 3 * 1024 * 1024) throw Error('Reanime 返回资料过大');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
const text = (value, max = 220) => typeof value === 'string' ? value.slice(0, max) : '';
function summary(row) {
  if (!slugPattern.test(row?.anime_id || '') || row.anime_id.length > 180) return null;
  const cover = row.cover_image?.large || row.cover_image?.extra_large || '';
  return {
    slug: row.anime_id, title: text(row.title?.english || row.title?.romaji), nativeTitle: text(row.title?.native),
    year: Number(row.season_year) || null, format: text(row.format, 30),
    episodes: Number(row.episodes_total || row.episodes) || 0,
    posterUrl: /^https:\/\/s4\.anilist\.co\//.test(cover) ? cover : '',
    sourcePage: ORIGIN + '/watch/' + row.anime_id
  };
}
async function detail(slug) {
  const body = await upstream('/watch/' + slug + '/__data.json?ep=1');
  const anime = pageData(body, 'anime'), episodes = pageData(body, 'episodes');
  if (anime?.anime_id !== slug || !summary(anime) || !Array.isArray(episodes)) throw Error('Reanime 影片资料不完整');
  return { ...summary(anime), anilistId: positive(anime.anilist_id), malId: positive(anime.mal_id),
    tmdbId: positive(anime.themoviedb_id), seasonNumber: positive(anime.external_seasons?.tmdb) || 1, mediaType: anime.format === 'MOVIE' ? 'movie' : 'tv',
    episodes: episodes.filter(row => positive(row.number ?? row.episode_number)).slice(0, 5000).map(row => ({
      number: positive(row.number ?? row.episode_number), title: text(row.title), dub: !!row.dubbed, sub: !!row.subbed
    }))
  };
}
export function sourcesFor(rows, slug, episode) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).flatMap(row => {
    if (!['dub', 'sub'].includes(row.dataType) || !['HD-1', 'HD-2'].includes(row.serverName)) return [];
    let url; try { url = new URL(row.dataLink); } catch { return []; }
    // Only the independently tested embed host is offered; never proxy arbitrary URLs.
    if (url.origin !== 'https://flixcloud.cc' || !/^\/e\/[a-zA-Z0-9]+$/.test(url.pathname) || url.username || url.password) return [];
    const version = url.searchParams.get('v');
    if (!['1', '2'].includes(version)) return [];
    const language = row.dataType;
    const embed = new URL(url.pathname, url.origin);
    embed.searchParams.set('v', version); embed.searchParams.set('a', language === 'dub' ? '1' : '0');
    embed.searchParams.set('autoPlay', 'false');
    const key = language + ':' + row.serverName;
    if (seen.has(key)) return []; seen.add(key);
    const sourcePage = new URL('/watch/' + slug, ORIGIN);
    sourcePage.searchParams.set('ep', episode); sourcePage.searchParams.set('lang', language); sourcePage.searchParams.set('server', row.serverName);
    return [{kind: 'embed', label: 'Reanime · ' + language.toUpperCase() + ' · ' + row.serverName + ' · EP' + episode,
      url: embed.href, language, server: row.serverName, sourcePage: sourcePage.href}];
  });
}
export default async function handler(request) {
  if (request.method !== 'GET') return reply(405, {error: '仅支持 GET'});
  const params = new URL(request.url).searchParams, action = params.get('action') || 'search';
  if (!['search', 'detail', 'sources'].includes(action)) return reply(400, {error: '查询方式无效'});
  const query = (params.get('q') || '').trim(), slug = params.get('slug') || '', episode = positive(params.get('episode'));
  if (action === 'search' && (!query || query.length > 80)) return reply(400, {error: '请输入 1–80 字的影片名称'});
  if (action !== 'search' && (!slugPattern.test(slug) || slug.length > 180)) return reply(400, {error: 'Reanime 影片编号无效'});
  if (action === 'sources' && !episode) return reply(400, {error: '请选择有效集数'});
  try {
    if (action === 'search') {
      const body = await upstream('/search/__data.json?q=' + encodeURIComponent(query) + '&limit=20');
      const data = pageData(body, 'initial');
      if (!Array.isArray(data?.results)) throw Error('Reanime 搜索资料格式已变化');
      return reply(200, {results: data.results.slice(0, 20).map(summary).filter(Boolean)});
    }
    const anime = await detail(slug);
    if (action === 'detail') return reply(200, {anime});
    if (!anime.episodes.some(row => row.number === episode)) return reply(400, {error: '该影片没有所选集数'});
    if (!anime.anilistId) throw Error('该影片缺少线路查询编号');
    const data = await upstream('/api/flix/' + anime.anilistId + '/' + episode + (anime.malId ? '?mal=' + anime.malId : ''));
    if (data.success !== true || !Array.isArray(data.servers)) throw Error('Reanime 线路资料暂不可用');
    return reply(200, {sources: sourcesFor(data.servers, slug, episode)});
  } catch (error) {
    console.warn('Reanime query failed:', error.message);
    return reply(502, {error: /Reanime/.test(error.message) ? error.message : 'Reanime 查询失败，请稍后重试或手动添加片源'});
  }
}
