import { CACHE_MS, JOB_MS, targetFrom, cacheKey, newId, digest, tokenMatches, publicJob, json } from './movie-cloud-core.mjs';

export function createMovieCloudApi({ store, now = Date.now }) {
  return async request => {
    if (request.method === 'GET') {
      const id = new URL(request.url).searchParams.get('job');
      if (!/^[a-f0-9]{48}$/.test(id ?? '')) return json({ message: '任务编号无效。' }, 400);
      const key = `jobs/${id}`;
      const job = await store.get(key, { type: 'json' });
      const output = publicJob(job, now());
      if (!output) {
        if (job) await store.delete(key);
        return json({ message: '任务不存在或已过期，请重新解析。' }, 404);
      }
      return json(output);
    }
    if (request.method !== 'POST') return json({ message: 'Method not allowed' }, 405);
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return json({ message: '不接受跨站解析请求。' }, 403);
    if (!request.headers.get('content-type')?.includes('application/json')) return json({ message: '请使用 JSON 请求。' }, 415);
    const text = await request.text();
    if (text.length > 1024) return json({ message: '请求过大。' }, 413);
    let target, input;
    try { input = JSON.parse(text); target = targetFrom(input); } catch { return json({ message: '请选择 EmbedBandit 和有效的影片编号。' }, 400); }
    const cached = await store.get(cacheKey(target), { type: 'json' });
    if (!input.refresh && cached?.status === 'ready' && cached.mediaExpiresAt > now()) {
      return json({ ...publicJob({ ...cached, expiresAt: Math.max(cached.expiresAt, cached.mediaExpiresAt) }, now()), cached: true });
    }
    const id = newId(), token = newId(), createdAt = now();
    const job = { id, ...target, tokenHash: digest(token), createdAt, expiresAt: createdAt + JOB_MS,
      status: 'queued', message: '已提交，正在准备云端解析。' };
    await store.setJSON(`jobs/${id}`, job);
    // The browser starts this one job with its existing same-origin platform session.
    // The capability authorizes only this random job; it is not a site credential.
    return json({ ...publicJob(job, now()), start: { id, token } }, 202);
  };
}

export function createMovieCloudWorker({ store, resolve, now = Date.now }) {
  return async ({ id, token }) => {
    if (!/^[a-f0-9]{48}$/.test(id ?? '')) return;
    const key = `jobs/${id}`, job = await store.get(key, { type: 'json' });
    if (!job || job.expiresAt <= now() || job.status !== 'queued' || !tokenMatches(token, job.tokenHash)) return;
    job.status = 'running'; job.message = '正在打开播放器并获取最新播放地址…';
    await store.setJSON(key, job);
    try {
      const result = await resolve(targetFrom(job));
      if (result.status === 'ready') {
        job.status = 'ready'; job.message = '已获取播放地址，请点击播放验证。';
        job.source = result.source; job.mediaExpiresAt = now() + CACHE_MS;
        await store.setJSON(cacheKey(job), { ...job, tokenHash: undefined, pageUrl: undefined });
      } else {
        job.status = result.status;
        job.message = ({ access_blocked: '该线路拒绝访问或要求验证，本次解析已停止。',
          protected: '检测到加密或受保护的媒体，本次解析已停止。',
          not_found: '本次未找到可用的 HLS 主清单，可返回原播放页。' })[result.status] || '本次解析未完成。';
      }
    } catch (error) {
      console.error('movie-cloud worker failed:', error?.name || 'Error', String(error?.message || '').replace(/https?:\/\/\S+/g, '[url]').slice(0, 300));
      job.status = 'error'; job.message = '云端解析失败，请稍后手动重试或返回原播放页。';
    }
    delete job.tokenHash;
    await store.setJSON(key, job);
  };
}
