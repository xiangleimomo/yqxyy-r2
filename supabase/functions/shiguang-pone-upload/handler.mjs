export async function handlePoneUpload(req, { env, fetcher = fetch } = {}) {
  const origin = req.headers.get('origin') || '';
  const allowed = ['https://yqxxyy.netlify.app','https://yqxyy.netlify.app','https://yqxyy-r2.netlify.app'].includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin', ...(allowed ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } : {}) };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (origin && !allowed) return json({ error: '请求来源无效。' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return json({ error: '仅支持上传。' }, 405);
  const authorization = req.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return json({ error: '请先登录收藏馆再上传。' }, 401);
  try {
    const auth = await fetcher(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { authorization, apikey: env('SUPABASE_ANON_KEY') }, signal: AbortSignal.timeout(10000) });
    if (!auth.ok || !(await auth.json()).id) return json({ error: '登录已失效，请重新登录。' }, 401);
    const contentType = req.headers.get('content-type') || '';
    if (!contentType.startsWith('multipart/form-data; boundary=')) return json({ error: '上传格式无效。' }, 400);
    const max = 1024 ** 3 + 65536;
    if (Number(req.headers.get('content-length')) > max) return json({ error: '单文件不能超过 1 GiB。' }, 413);
    let bytes = 0;
    const body = req.body.pipeThrough(new TransformStream({ transform(chunk, controller) { bytes += chunk.byteLength; if (bytes > max) throw new Error('too large'); controller.enqueue(chunk); } }));
    const upstream = await fetcher('https://pone.rs/upload', { method: 'POST', headers: { 'content-type': contentType }, body, duplex: 'half', signal: AbortSignal.timeout(130000), redirect: 'error' });
    if (!upstream.ok) return json({ error: `pone 上传失败（${upstream.status}），请稍后重试。` }, 502);
    const result = await upstream.json();
    const url = new URL(result.files?.[0]?.url);
    if (!result.success || result.files?.length !== 1 || url.protocol !== 'https:' || url.hostname !== 'u.pone.rs' || url.username || url.password) throw new Error('invalid response');
    return json({ url: url.href });
  } catch { return json({ error: '上传超时或连接中断。请重试；较大的视频可先压缩。' }, 502); }
}
