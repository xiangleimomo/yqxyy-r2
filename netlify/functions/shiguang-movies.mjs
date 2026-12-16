const API = 'https://api.themoviedb.org/3';
function movie(data, type = 'movie') {
  const series = type === 'tv';
  const credits = series ? (data.created_by?.length ? data.created_by : data.production_companies || []) : (data.credits?.crew || []).filter(person => person.job === 'Director');
  const date = series ? data.first_air_date : data.release_date;
  const poster = typeof data.poster_path === 'string' && /^\/[\w.-]+$/.test(data.poster_path) ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : '';
  return { id: data.id, title: String((series ? data.name : data.title) || (series ? data.original_name : data.original_title) || '').slice(0, 160), original_title: String((series ? data.original_name : data.original_title) || '').slice(0, 160), release_date: /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : '', poster, source: `https://www.themoviedb.org/${type}/${data.id}`, director: credits.map(person => person.name).join(' / ').slice(0, 120), ...(series && Number.isInteger(data.number_of_episodes) && data.number_of_episodes >= 0 && data.number_of_episodes <= 100000 ? { episodes: data.number_of_episodes } : {}) };
}
export async function handleMovieRequest(request, { token = (process.env.TMDB_READ_ACCESS_TOKEN || process.env.TMDB_API_READ_TOKEN), fetcher = fetch } = {}) {
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  if (request.method !== 'GET') return json({ error: '仅支持搜索请求。' }, 405);
  const params = new URL(request.url).searchParams;
  const media = params.get('type') || 'movie';
  if (!['movie', 'tv'].includes(media)) return json({ error: '请选择电影或剧集。' }, 400);
  const label = media === 'tv' ? '剧集' : '电影';
  const query = (params.get('q') || '').trim(), id = params.get('id');
  if (id ? !/^[1-9]\d{0,9}$/.test(id) : !query || query.length > 160) return json({ error: `请输入有效的${label}名称。` }, 400);
  if (!token) return json({ error: `${label}搜索正在配置中，请先使用手动添加。` }, 503);
  const url = new URL(id ? `${API}/${media}/${id}` : `${API}/search/${media}`);
  url.searchParams.set('language', 'zh-CN');
  if (id) url.searchParams.set('append_to_response', 'credits');
  else { url.searchParams.set('query', query); url.searchParams.set('include_adult', 'false'); url.searchParams.set('page', '1'); }
  try {
    const response = await fetcher(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return json({ error: response.status === 429 ? '搜索较频繁，请稍等片刻再试。' : `${label}资料暂时无法读取，请稍后再试或手动添加。` }, response.status === 429 ? 429 : 502);
    const data = await response.json();
    return json(id ? movie(data, media) : { results: (data.results || []).filter(item => !item.adult && Number.isInteger(item.id) && item.id > 0).slice(0, 20).map(item => movie(item, media)) });
  } catch { return json({ error: `${label}搜索连接超时，请稍后再试或手动添加。` }, 502); }
}
export default request => handleMovieRequest(request);
