const SITE = 'https://z-lib.by';
function text(value = '') {
  return value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
    if (entity.startsWith('#')) {
      const point = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    }
    return ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' })[entity.toLowerCase()] || match;
  }).replace(/\s+/g, ' ').trim();
}
function attr(html, name) {
  return text(html.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1] || '');
}
function slot(html, name) {
  return text(html.match(new RegExp(`<div\\b[^>]*\\bslot=["']${name}["'][^>]*>([\\s\\S]*?)<\\/div>`, 'i'))?.[1] || '');
}
export function parseZlibBooks(html) {
  const results = [], seen = new Set();
  for (const match of html.matchAll(/<z-bookcard\b([^>]*)>([\s\S]*?)<\/z-bookcard>/gi)) {
    const [, attributes, body] = match;
    const id = attr(attributes, 'id'), title = slot(body, 'title'), author = slot(body, 'author');
    if (!/^\d{1,20}$/.test(id) || !title || seen.has(id) || attr(attributes, 'deleted') === '1') continue;
    let source, cover = '';
    try {
      const url = new URL(attr(attributes, 'href'), SITE);
      if (url.origin !== SITE || !/^\/book\/[a-zA-Z0-9]+\/[^/]+\.html$/.test(url.pathname) || url.username || url.password || url.href.length > 2048) continue;
      url.search = ''; url.hash = ''; source = url.href;
    } catch { continue; }
    try {
      const image = body.match(/<img\b[^>]*>/i)?.[0] || '';
      const url = new URL(attr(image, 'data-src') || attr(image, 'src'));
      if (url.protocol === 'https:' && (url.hostname === 'cdn-zlib.sk' || url.hostname.endsWith('.cdn-zlib.sk')) && !url.username && !url.password && url.href.length <= 2048) cover = url.href;
    } catch { /* Missing covers remain selectable. */ }
    const signature = `${title}\n${author}\n${cover}`;
    if (seen.has(signature)) continue;
    seen.add(id); seen.add(signature);
    results.push({ id, provider: 'zlib', title: title.slice(0, 160), author: author.slice(0, 120), publisher: attr(attributes, 'publisher').slice(0, 120), cover, source });
    if (results.length === 20) break;
  }
  return results;
}
export async function searchZlib(query, fetcher = fetch) {
  const response = await fetcher(`${SITE}/s/${encodeURIComponent(query)}`, { headers: { Accept: 'text/html' }, redirect: 'error', signal: AbortSignal.timeout(10000) });
  if ([401, 403, 429, 503].includes(response.status)) return { status: 503, data: { code: 'browser_verification', error: 'Z-Library 暂不允许后台搜索。请点击下方“在 Z-Library 搜索”，找到图书后复制封面图片地址，切换手动添加粘贴。' } };
  if (!response.ok) return { status: 502, data: { error: 'Z-Library 暂时无法访问，请使用微信读书或手动添加。' } };
  const html = await response.text();
  if (/Checking your browser|Just a moment|cf-chl-|challenge-platform/i.test(html)) return { status: 503, data: { code: 'browser_verification', error: 'Z-Library 要求浏览器验证，暂时无法自动读取。可点击下方原站搜索，复制封面图片地址后手动添加。' } };
  const results = parseZlibBooks(html);
  if (!results.length && !/searchResult|no.{0,20}(?:results|books)|nothing.{0,20}found|未找到|没有找到/i.test(html)) return { status: 502, data: { error: '暂时无法识别 Z-Library 的搜索结果，请使用原站搜索或切换微信读书。' } };
  return { status: 200, data: { results } };
}
