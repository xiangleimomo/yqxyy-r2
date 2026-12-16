export function wereadCover(value, size = 't9') {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) return '';
    if (url.hostname === 'cdn.weread.qq.com' && url.pathname.startsWith('/weread/cover/')) {
      url.pathname = url.pathname.replace(/\/(?:s|t6|t9)_([^/]+)$/, `/${size}_$1`);
    }
    return url.href;
  } catch { return ''; }
}
export function lowerWereadCover(value) {
  try {
    const url = new URL(value);
    if (url.hostname !== 'cdn.weread.qq.com' || !url.pathname.startsWith('/weread/cover/') || !/\/t9_/.test(url.pathname)) return '';
    return wereadCover(value, 't6');
  } catch { return ''; }
}
