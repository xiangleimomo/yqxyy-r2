import test from 'node:test';
import assert from 'node:assert/strict';
import { targetFrom, manifestInfo, publicJob, digest, cacheKey } from '../netlify/lib/movie-cloud-core.mjs';
import { createMovieCloudApi, createMovieCloudWorker } from '../netlify/lib/movie-cloud-service.mjs';
import { publicAddress } from '../netlify/lib/movie-cloud-browser.mjs';

function memoryStore() {
  const entries = new Map();
  return { entries, get: async key => structuredClone(entries.get(key) ?? null),
    setJSON: async (key, value) => entries.set(key, structuredClone(value)), delete: async key => entries.delete(key) };
}
const request = input => new Request('https://example.net/.netlify/functions/movie-cloud', {
  method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://example.net' }, body: JSON.stringify(input),
});
test('only supported numeric movie targets are accepted; prototype names and arbitrary URLs are rejected', () => {
  assert.equal(targetFrom({ tmdbId: 671 }).pageUrl, 'https://embedbandit.com/embed/movie?tmdb=671');
  for (const input of [{ provider: '__proto__', tmdbId: 671 }, { provider: '111movies', tmdbId: 671 }, { tmdbId: '671&url=http://localhost' }, { tmdbId: -2 }]) assert.throws(() => targetFrom(input));
});
test('reject HTML errors and preserve master/audio semantics; encryption stops eligibility', () => {
  assert.equal(manifestInfo('<html>Forbidden</html>', 'https://cdn.example/a.m3u8'), null);
  const parsed = manifestInfo('#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="en",URI="audio/index.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=100,RESOLUTION=1280x720,AUDIO="en"\nvideo/index.m3u8', 'https://cdn.example/master.m3u8');
  assert.equal(parsed.kind, 'master'); assert.deepEqual(parsed.qualities, ['1280x720']);
  assert.equal(manifestInfo('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key"', 'https://cdn.example/a').encrypted, true);
});
test('queue, authorized worker, ready status, cache and forced refresh form a complete flow', async () => {
  const store = memoryStore(); let clock = 1000, calls = 0;
  const api = createMovieCloudApi({ store, now: () => clock });
  const worker = createMovieCloudWorker({ store, now: () => clock, resolve: async () => { calls++; return { status: 'ready', source: { type: 'hls', url: 'https://cdn.example/master.m3u8' } }; } });
  const queuedResponse = await api(request({ tmdbId: 671 }));
  assert.equal(queuedResponse.status, 202); const queued = await queuedResponse.json();
  assert.equal(queued.status, 'queued'); assert.equal(queued.tokenHash, undefined); assert.equal(queued.token, undefined);
  assert.ok(queued.start.token);
  await worker({ ...queued.start, token: 'wrong' }); assert.equal(calls, 0);
  await worker(queued.start); assert.equal(calls, 1);
  const ready = await (await api(new Request(`https://example.net/.netlify/functions/movie-cloud?job=${queued.id}`))).json();
  assert.equal(ready.status, 'ready'); assert.equal(ready.source.url, 'https://cdn.example/master.m3u8');
  await worker(queued.start); assert.equal(calls, 1, 'completed tasks must not launch another browser');
  const cached = await (await api(request({ tmdbId: 671 }))).json(); assert.equal(cached.cached, true); assert.equal(cached.start, undefined);
  const refresh = await (await api(request({ tmdbId: 671, refresh: true }))).json(); assert.notEqual(refresh.id, queued.id); assert.ok(refresh.start.token);
  clock += 301_000;
  const expired = await (await api(new Request(`https://example.net/.netlify/functions/movie-cloud?job=${queued.id}`))).json();
  assert.equal(expired.status, 'expired'); assert.equal(expired.source, undefined);
});
test('refusal produces an explicit terminal state without cache or automatic retry', async () => {
  const store = memoryStore();
  const api = createMovieCloudApi({ store });
  const worker = createMovieCloudWorker({ store, resolve: async () => ({ status: 'access_blocked' }) });
  const queued = await (await api(request({ tmdbId: 671 }))).json();
  await worker(queued.start); await worker(queued.start);
  const result = await store.get(`jobs/${queued.id}`);
  assert.equal(result.status, 'access_blocked'); assert.equal(result.source, undefined);
  assert.equal(await store.get(cacheKey(targetFrom({ tmdbId: 671 }))), null);
});
test('expired start capabilities cannot launch a browser', async () => {
  const store = memoryStore(); let clock = 1000;
  const api = createMovieCloudApi({ store, now: () => clock });
  const queued = await (await api(request({ tmdbId: 671 }))).json();
  clock += 601_000;
  const worker = createMovieCloudWorker({ store, now: () => clock, resolve: async () => assert.fail('must not start expired job') });
  await worker(queued.start);
  const response = await api(new Request(`https://example.net/api?job=${queued.id}`)); assert.equal(response.status, 404);
});
test('job secrets and internal page URLs never leave the API; expired jobs are not served', () => {
  const job = { id: 'id', status: 'running', expiresAt: 20, tokenHash: digest('private'), pageUrl: 'private', message: 'working' };
  assert.equal(publicJob(job, 10).tokenHash, undefined); assert.equal(publicJob(job, 10).pageUrl, undefined);
  assert.equal(publicJob(job, 21), null);
});
test('cross-site queue requests and private network targets are rejected', async () => {
  const api = createMovieCloudApi({ store: memoryStore(), dispatch: async () => assert.fail('must not dispatch') });
  const foreign = new Request('https://example.net/api', { method: 'POST', headers: { origin: 'https://other.net', 'content-type': 'application/json' }, body: '{"tmdbId":671}' });
  assert.equal((await api(foreign)).status, 403);
  for (const address of ['127.0.0.1', '10.2.3.4', '172.16.1.1', '169.254.169.254', '192.168.1.2', '::1', 'fc00::1', '::ffff:127.0.0.1']) assert.equal(publicAddress(address), false, address);
  assert.equal(publicAddress('8.8.8.8'), true); assert.equal(publicAddress('2606:4700:4700::1111'), true);
});
