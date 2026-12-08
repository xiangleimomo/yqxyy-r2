import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { observePlayer } from '../netlify/lib/movie-cloud-browser.mjs';

test('normal player interaction captures the master, preserves audio, and stops at document refusal', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.TEST_CHROME_PATH ? { executablePath: process.env.TEST_CHROME_PATH } : {}) });
  try {
    const original = browser.newContext.bind(browser);
    let refused = false, clicked = 0;
    browser.newContext = async options => {
      const context = await original(options);
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/master.m3u8') return route.fulfill({ contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="en",URI="audio/index.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=100,RESOLUTION=1280x720,AUDIO="en"\nvideo/index.m3u8' });
        if (refused) return route.fulfill({ status: 403, body: 'Forbidden' });
        return route.fulfill({ contentType: 'text/html', body: '<button aria-label="Play" onclick="fetch(\'/master.m3u8\')">Play</button>' });
      });
      context.on('request', request => { if (request.url().endsWith('/master.m3u8')) clicked++; });
      return context;
    };
    const target = { pageUrl: 'https://embedbandit.com/embed/movie?tmdb=671' };
    const result = await observePlayer(browser, target, { seconds: 7, guardNetwork: false });
    assert.equal(result.status, 'ready'); assert.equal(result.source.url, 'https://embedbandit.com/master.m3u8');
    assert.equal(clicked, 1);
    refused = true;
    assert.equal((await observePlayer(browser, target, { seconds: 3, guardNetwork: false })).status, 'access_blocked');
    assert.equal(clicked, 1, 'access refusal must not trigger playback');
  } finally { await browser.close(); }
});
