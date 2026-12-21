import { normalizeTravelMedia, MAX_TRAVEL_MEDIA } from '../../../shiguang/js/travel-media.js';
import { parseWechatLink, articleBody, decodeHTML } from './wechat-html.mjs';
function attr(tag,name) { return decodeHTML(tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']*)["']`,'i'))?.[1] || ''); }
function mediaURL(value, video = false) {
  try {
    const url = new URL(value.startsWith('//') ? 'https:'+value : value);
    const allowed = video ? ['qq.com','qpic.cn','qlogo.cn'].some(host => url.hostname === host || url.hostname.endsWith('.'+host)) : ['mmbiz.qpic.cn','mmbiz.qlogo.cn'].includes(url.hostname);
    return allowed && url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2048 ? url.href : '';
  } catch { return ''; }
}
export function extractWechatArticle(html, source) {
  const body = articleBody(html);
  if (!body) throw new Error('未读取到公众号正文，可能需要微信验证、登录，或文章已不可访问。');
  const media = [], seen = new Set(); let unresolvedImages = 0, unresolvedVideos = 0;
  const add = (type,url) => { if (seen.has(url)) return; seen.add(url); media.push({type,url}); };
  for (const match of body.matchAll(/<img\b[^>]*>/gi)) {
    const raw = attr(match[0],'data-src') || attr(match[0],'src');
    if (!raw || raw.startsWith('data:')) continue;
    const url = mediaURL(raw);
    if (url) add('image',url); else unresolvedImages++;
  }
  const withSources = body.replace(/<video\b([^>]*)>([\s\S]*?)<\/video>/gi, (whole,attrs,inside) => {
    const raw = attr(attrs,'src') || attr(attrs,'data-src') || attr(inside.match(/<source\b[^>]*>/i)?.[0] || '', 'src');
    const url = mediaURL(raw,true); if (url) add('video',url); else unresolvedVideos++;
    return '';
  });
  for (const match of withSources.matchAll(/<(?:iframe|mp-video|mp-common-videosnap|mp-common-videoplayer)\b[^>]*>/gi)) {
    const tag=match[0];
    if (/^<iframe/i.test(tag) && !/video|vid=|data-mpvid/i.test(tag)) continue;
    const raw=attr(tag,'data-src') || attr(tag,'src');
    const url=mediaURL(raw,true);
    if (url && /\.mp4(?:[?#]|$)/i.test(url)) add('video',url); else unresolvedVideos++;
  }
  if (!media.length) throw new Error(unresolvedVideos ? '文章中的视频只有播放器信息，没有公开可直接播放的视频地址。请手动添加视频直链或在原文中观看。' : '文章正文中未找到可直接读取的图片或视频地址。');
  if (media.length > MAX_TRAVEL_MEDIA) throw new Error(`文章包含 ${media.length} 项媒体，超过每段旅程 ${MAX_TRAVEL_MEDIA} 项的上限。请分成多条记录添加。`);
  const titleTag = html.match(/<h[12]\b[^>]*\bid=["']activity-name["'][^>]*>([\s\S]*?)<\/h[12]>/i)?.[1] || html.match(/<meta\b[^>]*property=["']og:title["'][^>]*>/i)?.[0];
  const title = titleTag?.startsWith('<meta') ? attr(titleTag,'content') : decodeHTML((titleTag || '').replace(/<[^>]*>/g,'')).trim();
  const missing = [unresolvedImages ? `${unresolvedImages} 张图片` : '', unresolvedVideos ? `${unresolvedVideos} 个视频` : ''].filter(Boolean).join('、');
  return { provider:'wechat', title:title.slice(0,160), source, media:normalizeTravelMedia(media), complete:!missing, unresolved_images:unresolvedImages, unresolved_videos:unresolvedVideos, warning:missing ? `另有 ${missing} 没有公开可用直链，未导入。这不是完整媒体列表；可在原文查看。` : '已读取正文中公开的图片与视频直链。外部链接可能过期或限制外站播放。' };
}
export async function importWechatArticle(value, fetcher=fetch) {
  let url=parseWechatLink(value); const signal=AbortSignal.timeout(12000);
  for (let step=0;step<4;step++) {
    const response=await fetcher(url,{redirect:'manual',signal,headers:{Accept:'text/html'}});
    if ([301,302,303,307,308].includes(response.status)) {
      url=new URL(response.headers.get('location') || '',url);
      if (url.origin!=='https://mp.weixin.qq.com' || url.username || url.password) throw new Error('公众号跳转到不支持的地址，未读取。');
      if (!/^\/s(?:\/|$)/.test(url.pathname)) throw new Error('微信对这次后台访问要求验证，未读取到文章正文；这不代表文章在普通浏览器里需要登录。可通过插件读取已打开的文章。');
      continue;
    }
    if (!response.ok) throw new Error('微信暂不允许读取这篇文章，请直接添加媒体链接。');
    const reader=response.body.getReader(),chunks=[];let length=0;
    while(true){const {done,value:chunk}=await reader.read();if(done)break;length+=chunk.length;if(length>3000000){await reader.cancel();throw new Error('文章页面过大，未完成读取。');}chunks.push(chunk);}
    const html=Buffer.concat(chunks).toString('utf8');
    return extractWechatArticle(html,parseWechatLink(url.href).href);
  }
  throw new Error('文章跳转次数过多，未完成读取。');
}
