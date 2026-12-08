const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.TEST_CHROME_PATH ? { executablePath: process.env.TEST_CHROME_PATH } : {}) });
  try {
    const page = await browser.newPage();
    let polls = 0, posts = 0, workerStarts = 0;
    await page.route('https://test.example/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/.netlify/functions/movie-cloud')) {
        if (url.pathname.endsWith('movie-cloud-worker')) { workerStarts++; return route.fulfill({ status: 202, body: '' }); }
        if (route.request().method() === 'POST') {
          posts++; await route.fulfill({ status: 202, json: { id: 'a'.repeat(48), status: 'queued', message: '任务已提交', start: { id: 'a'.repeat(48), token: 'test-job-capability' } } });
        } else { polls++; await route.fulfill({ json: { status: 'access_blocked', message: '该线路要求验证，本次解析已停止。' } }); }
        return;
      }
      if (url.pathname === '/data/movie-hub-catalog.json') return route.fulfill({ json: { films: [{ tmdbId: 671, title: 'Harry Potter', titleZh: '哈利波特', year: 2001 }] } });
      const name = url.pathname.split('/').pop() || 'index.html';
      if (!['index.html', 'app.js', 'style.css'].includes(name)) return route.abort();
      const body = await fs.readFile(path.join(__dirname, '../source-lab/movie-cloud', name));
      return route.fulfill({ body, contentType: name.endsWith('.js') ? 'application/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html' });
    });
    await page.goto('https://test.example/source-lab/movie-cloud/');
    await page.locator('#film').selectOption('671');
    await page.getByRole('button', { name: '获取播放地址' }).click();
    await page.waitForFunction(() => document.getElementById('status').textContent.includes('要求验证'));
    assert.equal(posts, 1); assert.equal(polls, 1); assert.equal(workerStarts, 1);
    assert.equal(await page.locator('#result').isVisible(), false);
    assert.equal(await page.locator('#resolve').isEnabled(), true);
    // A cached ready result must be displayed without starting another background job.
    await page.route('https://test.example/.netlify/functions/movie-cloud**', route => route.fulfill({ json: { status: 'ready', tmdbId: 671, cached: true, source: { type: 'hls', url: 'https://cdn.example/master.m3u8', qualities: ['1280x720'] } } }));
    await page.evaluate(() => { window.Hls = class { static Events = { ERROR: 'error' }; static isSupported() { return true; } on() {} loadSource() {} attachMedia() {} destroy() {} }; });
    await page.locator('#tmdb').fill('671');
    await page.locator('#resolve').click();
    await page.waitForFunction(() => !document.getElementById('result').hidden);
    assert.equal(await page.locator('#source').inputValue(), 'https://cdn.example/master.m3u8');
    assert.match(await page.locator('#resultTitle').innerText(), /哈利波特/);
    // Changing films must cancel polling and must not attach an old result to the next film.
    await page.route('https://test.example/.netlify/functions/movie-cloud**', route => route.fulfill({ status: 202, json: { id: 'b'.repeat(48), status: 'queued', message: '正在解析' } }));
    await page.locator('#resolve').click();
    await page.locator('#tmdb').fill('862');
    await page.waitForTimeout(3300);
    assert.match(await page.locator('#status').innerText(), /影片已切换/);
    assert.equal(await page.locator('#resolve').isEnabled(), true);
    assert.equal(await page.locator('#film').inputValue(), '', 'manual ID must not leave a different film selected');
    await fs.mkdir('test-results', { recursive: true });
    await page.screenshot({ path: 'test-results/movie-cloud-page.png', fullPage: true });
    console.log('Cloud resolver UI: same-origin start, refusal handling, polling cancellation, cached result and manual retry passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
