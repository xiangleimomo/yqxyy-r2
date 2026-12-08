import { CACHE_MS, JOB_MS, targetFrom, cacheKey, newId, digest, tokenMatches, publicJob, json } from './movie-cloud-core.mjs';

export function createMovieCloudApi({ store, dispatch, now = Date.now }) {
  return async request => {
    if (request.method === 'GET') {
      const id = new URL(request.url).searchParams.get('job');
      if (!/^[a-f0-9]{48}$/.test(id ?? '')) return json({ message: '��������Ч��' }, 400);
      const key = `jobs/${id}`;
      const job = await store.get(key, { type: 'json' });
      const output = publicJob(job, now());
      if (!output) {
        if (job) await store.delete(key);
        return json({ message: '���񲻴��ڻ��ѹ��ڣ������½�����' }, 404);
      }
      return json(output);
    }
    if (request.method !== 'POST') return json({ message: 'Method not allowed' }, 405);
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return json({ message: '�����ܿ�վ��������' }, 403);
    if (!request.headers.get('content-type')?.includes('application/json')) return json({ message: '��ʹ�� JSON ����' }, 415);
    const text = await request.text();
    if (text.length > 1024) return json({ message: '�������' }, 413);
    let target, input;
    try { input = JSON.parse(text); target = targetFrom(input); } catch { return json({ message: '��ѡ�� EmbedBandit ����Ч��ӰƬ��š�' }, 400); }
    const cached = await store.get(cacheKey(target), { type: 'json' });
    if (!input.refresh && cached?.status === 'ready' && cached.mediaExpiresAt > now()) {
      return json({ ...publicJob({ ...cached, expiresAt: Math.max(cached.expiresAt, cached.mediaExpiresAt) }, now()), cached: true });
    }
    const id = newId(), token = newId(), createdAt = now();
    const job = { id, ...target, tokenHash: digest(token), createdAt, expiresAt: createdAt + JOB_MS,
      status: 'queued', message: '���ύ������׼���ƶ˽�����' };
    await store.setJSON(`jobs/${id}`, job);
    try {
      await dispatch({ id, token });
    } catch {
      job.status = 'error'; job.message = '�ƶ�����δ�����������Ժ��ֶ����ԡ�';
      await store.setJSON(`jobs/${id}`, job);
      return json(publicJob(job, now()), 503);
    }
    return json(publicJob(job, now()), 202);
  };
}

export function createMovieCloudWorker({ store, resolve, now = Date.now }) {
  return async ({ id, token }) => {
    if (!/^[a-f0-9]{48}$/.test(id ?? '')) return;
    const key = `jobs/${id}`, job = await store.get(key, { type: 'json' });
    if (!job || job.expiresAt <= now() || job.status !== 'queued' || !tokenMatches(token, job.tokenHash)) return;
    job.status = 'running'; job.message = '���ڴ򿪲���������ȡ���²��ŵ�ַ��';
    await store.setJSON(key, job);
    try {
      const result = await resolve(targetFrom(job));
      if (result.status === 'ready') {
        job.status = 'ready'; job.message = '�ѻ�ȡ���ŵ�ַ������������֤��';
        job.source = result.source; job.mediaExpiresAt = now() + CACHE_MS;
        await store.setJSON(cacheKey(job), { ...job, tokenHash: undefined, pageUrl: undefined });
      } else {
        job.status = result.status;
        job.message = ({ access_blocked: '����·�ܾ����ʻ�Ҫ����֤�����ν�����ֹͣ��',
          protected: '��⵽���ܻ��ܱ�����ý�壬���ν�����ֹͣ��',
          not_found: '����δ�ҵ����õ� HLS ���嵥���ɷ���ԭ����ҳ��' })[result.status] || '���ν���δ��ɡ�';
      }
    } catch {
      job.status = 'error'; job.message = '�ƶ˽���ʧ�ܣ����Ժ��ֶ����Ի򷵻�ԭ����ҳ��';
    }
    delete job.tokenHash;
    await store.setJSON(key, job);
  };
}
