export function decodeHTML(value = '') {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
    if (entity.startsWith('#')) { const point = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2),16) : Number(entity.slice(1)); return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ''; }
    return ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[entity.toLowerCase()] || match;
  });
}
export function articleBody(html) {
  const start = /<div\b[^>]*\bid\s*=\s*["']js_content["'][^>]*>/i.exec(html);
  if (!start) return '';
  const offset = start.index + start[0].length, remainder = html.slice(offset);
  let depth = 1;
  for (const match of remainder.matchAll(/<\/?div\b[^>]*>/gi)) {
    depth += /^<\//.test(match[0]) ? -1 : 1;
    if (!depth) return remainder.slice(0, match.index);
  }
  return '';
}
export function parseWechatLink(value) {
  const match = String(value || '').replace(/\\([:/._&?=])/g,'$1').match(/https:\/\/mp\.weixin\.qq\.com\/[^\s<>"“”]+/);
  if (!match) throw new Error('请粘贴微信公众号文章链接。');
  const url = new URL(match[0].replace(/[；;，,。！!）)]+$/,''));
  if (url.origin !== 'https://mp.weixin.qq.com' || url.username || url.password) throw new Error('仅支持微信公众平台的文章链接。');
  if (/^\/s\/[a-zA-Z0-9_-]+$/.test(url.pathname)) return new URL(url.origin + url.pathname);
  if (url.pathname !== '/s') throw new Error('请使用具体公众号文章的分享链接。');
  const biz=url.searchParams.get('__biz'), mid=url.searchParams.get('mid'), idx=url.searchParams.get('idx'), sn=url.searchParams.get('sn');
  if (!biz || !/^[a-zA-Z0-9+/=]{1,100}$/.test(biz) || !/^\d{1,20}$/.test(mid || '') || !/^[1-9]\d?$/.test(idx || '') || !/^[a-f0-9]{32}$/i.test(sn || '')) throw new Error('文章链接不完整，请重新复制分享链接。');
  const clean = new URL('https://mp.weixin.qq.com/s');
  for (const [key,val] of [['__biz',biz],['mid',mid],['idx',idx],['sn',sn]]) clean.searchParams.set(key,val);
  return clean;
}
