process.chdir(require('node:path').resolve(__dirname, '..'));
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    let mode = 'ready', posts = 0, polls = 0;
    await page.route('https://fixture.test/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/.netlify/functions/movie-cloud')) {
        if (mode === 'unavailable') return route.fulfill({ status: 503, json: { message: '云端服务尚未连接' } });
        if (route.request().method() === 'POST') {
          posts++;
          return route.fulfill({ status: 202, json: { id: 'a'.repeat(48), status: 'queued', message: '正在解析' } });
        }
        polls++;
        if (mode === 'pending') return route.fulfill({ json: { id: 'a'.repeat(48), status: 'running' } });
        return route.fulfill({ json: { status: 'ready', tmdbId: 671, source: { type: 'hls', url: 'https://media.test/cloud-master.m3u8' } } });
      }
      return route.fulfill({ contentType: 'text/html', body: '<main id="app"></main>' });
    });
    await page.route('https://media.test/**', route => route.fulfill({ body: '' }));
    await page.goto('https://fixture.test/#/movie/film');
    await page.addStyleTag({ content: fs.readFileSync('css/movies.css', 'utf8') });
    await page.addScriptTag({ content: fs.readFileSync('js/web-embed-guard.js', 'utf8') });
    await page.addScriptTag({ content: fs.readFileSync('js/movies.js', 'utf8') });
    await page.evaluate(() => {
      window.loadedSources = [];
      window.Hls = class {
        static isSupported() { return true; } static Events = { ERROR: 'error' };
        on() {} loadSource(url) { loadedSources.push(url); } attachMedia() {} destroy() {} stopLoad() {}
      };
      window.MediaShelf = { bindCards() {}, bindPlayer() {}, record() {} };
      window.app = { el: () => document.getElementById('app'), escapeHtml: s => String(s) };
      const film = { id: 'film', tmdbId: 671, mediaType: 'movie', titleZh: '测试影片',
        embedUrl: 'https://media.test/embed', directSources: [{ url: 'https://media.test/original.m3u8', label: '直链播放' }, { url: 'https://media.test/backup.m3u8', label: '备用直链' }] };
      MovieClassroom.getLibrary = async () => ({ series: [{ films: [['film', 'Film', '测试影片']] }], playableById: new Map([['film', film]]) });
      MovieClassroom.attachDirectPoster = () => {};
      MovieClassroom.attachMovieControls = (app, video) => { const c = document.createElement('div'); c.className = 'sf-desktop-player-controls'; video.parentElement.append(c); };
      return MovieClassroom.renderWatch(app, 'film');
    });
    const openMenu = () => page.locator('.movie-source-trigger').click();
    await openMenu();
    assert.equal(await page.getByRole('button', { name: '云端解析源', exact: true }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /^直链播放/ }).count(), 1);
    assert.equal(await page.getByRole('button', { name: '备用直链', exact: true }).count(), 1);
    mode = 'unavailable';
    await page.getByRole('button', { name: '云端解析源', exact: true }).click();
    await page.waitForFunction(() => document.getElementById('moviePlayerStatus').textContent.includes('尚未连接'));
    assert.equal(await page.evaluate(() => loadedSources.at(-1)), 'https://media.test/original.m3u8');
    assert.equal(page.url(), 'https://fixture.test/#/movie/film', 'resolving must not navigate to another page');
    mode = 'ready';
    await page.getByRole('button', { name: '云端解析源', exact: true }).click();
    await page.waitForFunction(() => loadedSources.at(-1) === 'https://media.test/cloud-master.m3u8');
    await openMenu();
    assert.equal(await page.getByRole('button', { name: /^云端解析源/ }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('video').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(posts, 1); assert.equal(polls, 1);
    mode = 'pending';
    await page.getByRole('button', { name: /^云端解析源/ }).click();
    await page.getByRole('button', { name: '备用直链', exact: true }).click();
    await page.waitForFunction(() => loadedSources.at(-1) === 'https://media.test/backup.m3u8');
    const before = polls;
    await page.waitForTimeout(3300);
    assert.equal(polls, before, 'switching sources must cancel polling');
    assert.equal(await page.evaluate(() => loadedSources.at(-1)), 'https://media.test/backup.m3u8');
    await openMenu();
    await page.getByRole('button', { name: '第三方播放器', exact: true }).click();
    await page.waitForSelector('iframe', { state: 'attached' });
    assert.equal(await page.locator('iframe').getAttribute('src'), 'https://media.test/embed');
    await openMenu();
    await page.getByRole('button', { name: '备用直链', exact: true }).click();
    await page.waitForFunction(() => loadedSources.at(-1) === 'https://media.test/backup.m3u8');
    await fs.promises.mkdir('test-results', { recursive: true });
    await openMenu();
    await page.screenshot({ path: 'test-results/movie-cloud-source-menu.png' });
    console.log('PASS: cloud source in existing menu, no navigation, error preserves old source, master loads in same player, cancellation and old backups.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
