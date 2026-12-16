import { searchZlib } from '../lib/shiguang/zlib-catalog.mjs';
import { wereadCover } from '../../shiguang/js/book-covers.js';
export function normalizeBook(info) {
  const id = String(info?.bookId || '');
  if (!/^\d{1,20}$/.test(id) || !info?.title) return null;
  let source = '';
  try {
    const url = new URL(info.readerLink);
    if (url.origin === 'https://weread.qq.com' && /^\/web\/reader\/[a-zA-Z0-9]+$/.test(url.pathname)) source = url.href;
  } catch { /* Some catalogue records have no reader link. */ }
  return { id, title: String(info.title).slice(0, 160), author: String(info.author || '').slice(0, 120), publisher: String(info.publisher || '').slice(0, 120), cover: wereadCover(info.cover), source };
}
export async function handleBookRequest(request, { fetcher = fetch } = {}) {
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  if (request.method !== 'GET') return json({ error: '仅支持图书搜索请求。' }, 405);
  const params = new URL(request.url).searchParams;
  const provider = params.get('provider') || 'weread';
  if (!['weread', 'zlib'].includes(provider)) return json({ error: '请选择有效的图书来源。' }, 400);
  const query = (params.get('q') || '').trim();
  if (!query || query.length > 160) return json({ error: '请输入书名或作者，最多 160 个字。' }, 400);
  if (provider === 'zlib') {
    try { const result = await searchZlib(query, fetcher); return json(result.data, result.status); }
    catch { return json({ error: '连接 Z-Library 失败，请稍后重试，或使用微信读书与手动添加。' }, 502); }
  }
  const url = new URL('https://weread.qq.com/web/search/global');
  url.searchParams.set('keyword', query);
  try {
    const response = await fetcher(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!response.ok) return json({ error: '微信读书搜索暂时不可用，请稍后重试或手动添加。' }, 502);
    const data = await response.json();
    if (!Array.isArray(data.books)) return json({ error: '微信读书搜索暂时不可用，请稍后重试或手动添加。' }, 502);
    const seen = new Set();
    const results = data.books.map(item => normalizeBook(item.bookInfo)).filter(book => {
      if (!book || seen.has(book.id)) return false;
      seen.add(book.id); return true;
    }).slice(0, 20);
    return json({ results });
  } catch { return json({ error: '连接微信读书失败，请稍后再试，或切换手动添加。' }, 502); }
}
export default request => handleBookRequest(request);
