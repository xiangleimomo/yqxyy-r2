import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { manifestInfo, validMediaUrl } from './movie-cloud-core.mjs';

const BLOCKED = /verify you are human|checking your browser|just a moment|captcha|access denied|sign in to watch|log in to watch|subscribe to watch|enable javascript and cookies/i;
const PLAY = ['button[aria-label*="play" i]', '.vjs-big-play-button', '.jw-display-icon-container', '.plyr__control--overlaid', 'button:has-text("Play")'];
export function publicAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127);
  }
  return isIP(address) === 6 && /^2[0-9a-f]{3}:/i.test(address); // public global unicast only
}

export async function observePlayer(browser, target, { seconds = 45, guardNetwork = true } = {}) {
  const context = await browser.newContext({ acceptDownloads: false });
  const page = await context.newPage();
  page.setDefaultTimeout(1500);
  let restricted = false, protectedMedia = false;
  const manifests = new Map(), pending = new Set(), clicked = new Set(), dnsCache = new Map();
  if (guardNetwork) await context.route('**/*', async route => {
    const raw = route.request().url();
    if (!validMediaUrl(raw)) return route.abort();
    const host = new URL(raw).hostname.replace(/^\[|\]$/g, '');
    try {
      if (!dnsCache.has(host)) dnsCache.set(host, lookup(host, { all: true }).then(rows => rows.length > 0 && rows.every(row => publicAddress(row.address))).catch(() => false));
      return await dnsCache.get(host) ? route.continue() : route.abort();
    } catch { return route.abort(); }
  });
  context.on('page', async popup => { if (popup !== page) await popup.close().catch(() => {}); });
  context.on('response', response => {
    const task = (async () => {
      try {
        const request = response.request(), type = response.headers()['content-type'] || '';
        if (request.resourceType() === 'document' && [401, 403, 429].includes(response.status())) restricted = true;
        if (response.status() !== 200) return;
        const candidate = /\.m3u8(?:[?#]|$)/i.test(response.url()) || /mpegurl/i.test(type);
        if (!candidate && !(['xhr', 'fetch'].includes(request.resourceType()) && /text|json/i.test(type))) return;
        if (Number(response.headers()['content-length'] || 0) > 1_000_000) return;
        const body = await response.text();
        const manifest = manifestInfo(body, response.url());
        if (manifest) {
          if (manifest.encrypted) protectedMedia = true;
          manifests.set(manifest.url, { ...manifest, frameUrl: request.frame().url() });
        }
      } catch { /* Detached responses and opaque advertising requests are not candidates. */ }
    })();
    pending.add(task); task.finally(() => pending.delete(task));
  });
  try {
    await page.goto(target.pageUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    const deadline = Date.now() + seconds * 1000;
    let foundAt = 0;
    while (Date.now() < deadline) {
      if (restricted || protectedMedia) break;
      for (const frame of page.frames()) {
        try {
          const body = (await frame.locator('body').innerText({ timeout: 700 })).slice(0, 12000);
          if (BLOCKED.test(body) || BLOCKED.test(await frame.title())) { restricted = true; break; }
          for (const selector of PLAY) {
            const key = frame.url() + selector;
            if (clicked.has(key)) continue;
            const button = frame.locator(selector).first();
            if (await button.count() && await button.isVisible()) {
              clicked.add(key); await button.click({ timeout: 1500 }); break;
            }
          }
        } catch { /* The player may navigate while initializing. */ }
      }
      const master = [...manifests.values()].find(item => item.kind === 'master' && item.frameUrl.startsWith('https://embedbandit.com/'));
      if (master && !foundAt) foundAt = Date.now();
      if (foundAt && Date.now() - foundAt >= 3000) break; // allow media child protection tags to arrive
      await page.waitForTimeout(750);
    }
    // Only a master belonging to the selected player is eligible, never an ad's HLS.
    const master = [...manifests.values()].find(item => item.kind === 'master' && item.frameUrl.startsWith('https://embedbandit.com/'));
    if (restricted) return { status: 'access_blocked' };
    if (protectedMedia) return { status: 'protected' };
    if (!master) return { status: 'not_found' };
    return { status: 'ready', source: { url: master.url, type: 'hls', qualities: master.qualities } };
  } finally {
    await context.close();
    await Promise.allSettled([...pending]);
  }
}

export async function resolveMovieCloud(target) {
  const [{ default: chromium }, { chromium: playwright }] = await Promise.all([import('@sparticuz/chromium'), import('playwright-core')]);
  const args = chromium.args.filter(arg => !/^--(?:disable-web-security|ignore-certificate-errors|allow-running-insecure-content)(?:=|$)/.test(arg));
  const browser = await playwright.launch({ args, executablePath: await chromium.executablePath(), headless: true });
  try { return await observePlayer(browser, target); } finally { await browser.close(); }
}
