import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const CACHE_MS = 5 * 60_000;
export const JOB_MS = 10 * 60_000;
export const PROVIDERS = Object.freeze({
  embedbandit: { name: 'EmbedBandit', movie: id => `https://embedbandit.com/embed/movie?tmdb=${id}` },
});
export function targetFrom(input) {
  const provider = input?.provider ?? 'embedbandit';
  const id = String(input?.tmdbId ?? '');
  if (!Object.hasOwn(PROVIDERS, provider) || !/^[1-9]\d{0,8}$/.test(id)) throw new Error('��ѡ����֧�ֵ���·����Ч��ӰƬ��š�');
  return { provider, tmdbId: Number(id), pageUrl: PROVIDERS[provider].movie(id) };
}
export const cacheKey = target => `cache/${target.provider}/${target.tmdbId}`;
export const newId = () => randomBytes(24).toString('hex');
export const digest = value => createHash('sha256').update(value).digest('hex');
export function tokenMatches(token, hash) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(hash ?? '')) return false;
  return timingSafeEqual(Buffer.from(digest(token), 'hex'), Buffer.from(hash, 'hex'));
}
export function validMediaUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') ? u.href : null;
  } catch { return null; }
}
export function manifestInfo(body, rawUrl) {
  const url = validMediaUrl(rawUrl);
  if (!url || typeof body !== 'string' || body.length > 1_000_000 || !body.replace(/^\uFEFF/, '').trimStart().startsWith('#EXTM3U')) return null;
  const lines = body.trim().split(/\r?\n/).map(line => line.trim());
  const master = lines.some(line => line.startsWith('#EXT-X-STREAM-INF:'));
  const encrypted = lines.some(line => /^#EXT-X-(?:SESSION-)?KEY:/.test(line) && !line.includes('METHOD=NONE'));
  // This independent path stops on encrypted streams, including ambiguous protection.
  const qualities = lines.filter(line => line.startsWith('#EXT-X-STREAM-INF:')).map(line => /RESOLUTION=(\d+x\d+)/.exec(line)?.[1]).filter(Boolean);
  return { url, type: 'hls', kind: master ? 'master' : 'media', encrypted, qualities };
}
export function publicJob(job, now = Date.now()) {
  if (!job || now > job.expiresAt) return null;
  const { id, status, provider, tmdbId, createdAt, expiresAt, message } = job;
  const output = { id, status, provider, tmdbId, createdAt, expiresAt, message };
  if (status === 'ready') {
    if (now >= job.mediaExpiresAt) return { ...output, status: 'expired', message: '��������ѹ��ڣ������½�����' };
    output.source = job.source;
    output.mediaExpiresAt = job.mediaExpiresAt;
  }
  return output;
}
export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
