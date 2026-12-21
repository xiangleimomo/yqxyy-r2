import { normalizeTravelMedia, MAX_TRAVEL_MEDIA } from '../../../shiguang/js/travel-media.js';
const allowed = url => url.protocol === 'https:' && !url.username && !url.password && ['www.xiaohongshu.com', 'xiaohongshu.com', 'xhslink.com'].includes(url.hostname) && (!url.port || url.port === '443');
export function parseShareLink(text) {
  const cleaned = String(text || '').replace(/\\([.:/])/g, '$1');
  const match = cleaned.match(/https:\/\/[^\s<>"“”]+/);
  if (!match) throw new Error('请粘贴小红书分享链接或完整分享文字。');
  const url = new URL(match[0].replace(/[；;，,。！!）)]+$/, ''));
  if (!allowed(url) || url.href.length > 4096) throw new Error('仅支持小红书笔记与 xhslink 分享链接。');
  if (url.hostname !== 'xhslink.com' && !/^\/(?:explore|discovery\/item)\/[a-f0-9]{24}\/?$/i.test(url.pathname)) throw new Error('请使用具体笔记的分享链接。');
  return url;
}
function parseState(text) {
  // The public page sometimes uses undefined in otherwise JSON state. Never run page JS.
  let out = '', quoted = false, escaped = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) { out += char; if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; continue; }
    if (char === '"') quoted = true;
    if (text.slice(i, i + 9) === 'undefined' && !/[\w$]/.test(text[i - 1] || '') && !/[\w$]/.test(text[i + 9] || '')) { out += 'null'; i += 8; } else out += char;
  }
  return JSON.parse(out);
}
function cdnURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname.endsWith('.xhscdn.com') ? url.href : '';
  } catch { return ''; }
}
export function extractNote(html, expectedId) {
  const stateText = html.match(/(?:window\.)?__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/i)?.[1]?.trim().replace(/;\s*$/, '');
  if (!stateText) throw new Error('分享页没有公开完整媒体资料，请直接添加图片或视频链接。');
  let state;
  try { state = parseState(stateText); } catch { throw new Error('暂时无法识别这条笔记的公开资料。'); }
  const detail = state.note?.noteDetailMap?.[expectedId];
  const note = detail?.note;
  if (!note || (note.noteId && note.noteId !== expectedId)) throw new Error('分享页没有公开这条笔记的完整媒体资料，可能需要登录。');
  const media = [];
  const video = cdnURL(note.video?.media?.stream?.h264?.[0]?.masterUrl || note.video?.media?.stream?.h265?.[0]?.masterUrl);
  if (note.type === 'video') {
    if (!video) throw new Error('这条视频没有公开可播放地址，请手动添加视频直链。');
    media.push({ type: 'video', url: video });
  } else {
    for (const image of note.imageList || []) {
      if (image.livePhoto || image.video || image.stream) throw new Error('笔记包含暂不支持完整读取的实况媒体，请直接添加图片或视频链接。');
      const url = cdnURL(image.infoList?.find(item => item.imageScene === 'WB_DFT')?.url || image.urlDefault || image.url);
      if (!url) throw new Error('笔记中有图片没有公开可读取的地址，未导入不完整的列表。');
      media.push({ type: 'image', url });
    }
    if (video) media.push({ type: 'video', url: video });
  }
  if (!media.length) throw new Error('这条笔记没有公开可读取的图片或视频。');
  if (media.length > MAX_TRAVEL_MEDIA) throw new Error(`这条笔记超过 ${MAX_TRAVEL_MEDIA} 项媒体，请分成多条记录添加。`);
  return { note_id: expectedId, title: String(note.title || '').slice(0, 160), source: `https://www.xiaohongshu.com/explore/${expectedId}`, media: normalizeTravelMedia(media), warning: '导入的是外部链接，可能过期或受防盗链限制。' };
}
export async function importNote(text, fetcher = fetch) {
  let url = parseShareLink(text);
  const timeout = AbortSignal.timeout(12000);
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetcher(url, { redirect: 'manual', signal: timeout, headers: { Accept: 'text/html' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location'); if (!location) throw new Error('分享链接跳转失败。');
      url = new URL(location, url);
      if (!allowed(url)) throw new Error('分享页跳转到不支持的地址，无法导入。');
      if (/\/login|\/website-login|\/captcha|\/404/.test(url.pathname)) throw new Error('小红书要求登录或验证，无法从该分享页自动读取全部媒体。可直接添加媒体链接。');
      continue;
    }
    if (!response.ok) throw new Error('小红书暂不允许读取该笔记，请直接添加媒体链接。');
    if (/\/login|\/captcha/.test(url.pathname)) throw new Error('小红书要求登录或验证，无法自动读取全部媒体。');
    const noteId = url.pathname.match(/\/(?:explore|discovery\/item)\/([a-f0-9]{24})/i)?.[1];
    if (!noteId) throw new Error('分享链接未跳转到具体笔记。');
    const reader = response.body.getReader(), chunks = []; let size = 0;
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 3000000) { await reader.cancel(); throw new Error('笔记页面过大，未完成导入。'); } chunks.push(value); }
    return extractNote(Buffer.concat(chunks).toString('utf8'), noteId);
  }
  throw new Error('分享链接跳转次数过多，无法导入。');
}
