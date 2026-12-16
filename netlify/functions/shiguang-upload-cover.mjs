export async function handleUploadCover(request, { fetcher = fetch } = {}) {
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return json({ error: '仅支持文件上传。' }, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: '请求来源无效。' }, 403);
  const authorization = request.headers.get('authorization') || '';
  const apikey = request.headers.get('apikey') || '';
  if (!/^Bearer \S+$/.test(authorization) || !apikey) return json({ error: '请先登录一起学英语。' }, 401);
  try {
    const auth = await fetcher('https://aswyecjfjayvrlijmwzl.supabase.co/auth/v1/user', { headers: { authorization, apikey }, signal: AbortSignal.timeout(10000) });
    if (!auth.ok || !(await auth.json()).id) return json({ error: '登录已失效。' }, 401);
    const body = await request.arrayBuffer();
    if (body.byteLength > 3200000) return json({ error: '文件过大，请缩小后重试。' }, 413);
    const form = await new Request(request.url, { method: 'POST', headers: { 'Content-Type': request.headers.get('content-type') || '' }, body }).formData();
    const file = form.get('file');
    if (!file || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) || file.size > 3 * 1024 * 1024 || !file.size) return json({ error: '请选择有效文件。' }, 400);
    const upload = new FormData(); upload.append('files[]', file, file.name || 'media');
    const response = await fetcher('https://pone.rs/upload', { method: 'POST', body: upload, signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error();
    const result = await response.json();
    const url = new URL(result.files?.[0]?.url);
    if (!result.success || url.protocol !== 'https:' || url.hostname !== 'u.pone.rs' || url.username || url.password) throw new Error();
    return json({ url: url.href });
  } catch { return json({ error: '文件上传失败，请稍后重试。原来的封面仍然保留。' }, 502); }
}
export default handleUploadCover;
