// Shared validation for private travel records. No media bytes are copied.
export const MAX_TRAVEL_MEDIA = 18;
export function normalizeTravelMedia(input = []) {
  if (!Array.isArray(input) || input.length > MAX_TRAVEL_MEDIA) throw new Error(`每段旅程最多添加 ${MAX_TRAVEL_MEDIA} 项图片或视频。`);
  const seen = new Set(), result = [];
  for (const item of input) {
    if (!item || !['image', 'video'].includes(item.type)) throw new Error('请选择图片或视频类型。');
    let url;
    try { url = new URL(item.url); } catch { throw new Error('媒体地址请使用有效的 HTTPS 链接。'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) throw new Error('媒体地址请使用有效的 HTTPS 链接。');
    if (seen.has(url.href)) continue;
    seen.add(url.href); result.push({ type: item.type, url: url.href });
  }
  if (new TextEncoder().encode(JSON.stringify(result)).length > 14000) throw new Error('媒体链接总长度过长，请减少数量后再保存。');
  return result;
}
export function mediaFromLines(images = '', videos = '') {
  return normalizeTravelMedia([...[...images.split(/\r?\n/)].map(url => ({ type: 'image', url: url.trim() })), ...videos.split(/\r?\n/).map(url => ({ type: 'video', url: url.trim() }))].filter(item => item.url));
}
