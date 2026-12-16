import { importWechatArticle } from '../lib/shiguang/wechat-article.mjs';
import { importNote } from '../lib/shiguang/xiaohongshu.mjs';
export async function handleNoteRequest(request, { fetcher = fetch } = {}) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return json({ error: '请提交分享链接。' }, 405);
  try {
    if (Number(request.headers.get('content-length')) > 10000) return json({ error: '分享文字过长。' }, 400);
    const text = await request.text(); if (text.length > 10000) return json({ error: '分享文字过长。' }, 400);
    const body = JSON.parse(text);
    if (typeof body.share !== 'string' || !body.share.trim()) return json({ error: '请粘贴分享链接。' }, 400);
    const provider = body.provider || (/https:\/\/mp\.weixin\.qq\.com\//i.test(body.share.replace(/\\([:/._&?=])/g, '$1')) ? 'wechat' : 'xiaohongshu');
    if (!['xiaohongshu', 'wechat'].includes(provider)) return json({ error: '请选择小红书笔记或公众号文章。' }, 400);
    return json(await (provider === 'wechat' ? importWechatArticle(body.share, fetcher) : importNote(body.share, fetcher)));
  } catch (error) { return json({ error: error.name === 'TimeoutError' ? '读取超时，请稍后再试或直接添加媒体链接。' : error.message || '读取失败，请直接添加媒体链接。' }, 422); }
}
export default request => handleNoteRequest(request);
