"""Observe normal browser playback of a public, authorized page."""
import argparse
import asyncio
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from playwright.async_api import async_playwright

DEFAULT_URL = 'https://flix2nite.org/watch/movie/671#embedbandit'
PLAY_SELECTORS = (
    'button[aria-label*="play" i]', '.vjs-big-play-button',
    '.jw-display-icon-container', '.plyr__control--overlaid',
    'button:has-text("Play")', 'button:has-text("����")',
)
BLOCK_MARKERS = ('verify you are human', 'checking your browser',
                 'enable javascript and cookies to continue',
                 'access denied', 'just a moment', 'captcha',
                 'sign in to watch', 'log in to watch', 'subscribe to watch')


def parse_manifest(body, url):
    body = body.lstrip('\ufeff\r\n ')
    if not body.startswith('#EXTM3U'):
        return None
    lines = [line.strip() for line in body.splitlines() if line.strip()]
    drm = any(line.startswith(('#EXT-X-KEY:', '#EXT-X-SESSION-KEY:')) and (
        'SAMPLE-AES' in line or ('KEYFORMAT=' in line and 'KEYFORMAT="identity"' not in line)
    ) for line in lines)
    variants = []
    for i, line in enumerate(lines[:-1]):
        if line.startswith('#EXT-X-STREAM-INF:') and not lines[i + 1].startswith('#'):
            variants.append(urljoin(url, lines[i + 1]))
    return {'url': url, 'kind': 'master' if variants else 'media',
            'variants': variants, 'drm_indicated': drm,
            'encryption_indicated': any(line.startswith(('#EXT-X-KEY:', '#EXT-X-SESSION-KEY:'))
                                        and 'METHOD=NONE' not in line for line in lines)}


async def probe(url, output, seconds, executable=None):
    result = {'page_url': url, 'observed_at': datetime.now(timezone.utc).isoformat(),
              'status': 'not_found', 'documents': [], 'frames': [], 'scripts': [],
              'manifest_candidates': [], 'manifests': [], 'interactions': [], 'errors': []}
    output.mkdir(parents=True, exist_ok=True)
    pending = set()
    seen_manifests = set()
    blocked_frames = set()
    frame_urls = set()
    script_urls = set()
    clicked = set()
    drm_seen = False

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, **({'executable_path': executable} if executable else {}))
        context = await browser.new_context(accept_downloads=False)
        page = await context.new_page()
        page.set_default_timeout(2000)

        async def inspect(response):
            nonlocal drm_seen
            try:
                request = response.request
                ct = response.headers.get('content-type', '').lower()
                if request.resource_type == 'document':
                    item = {'url': response.url, 'http_status': response.status}
                    result['documents'].append(item)
                    if response.status in (401, 403, 429):
                        blocked_frames.add(request.frame)
                        result['status'] = 'access_blocked'
                candidate = '.m3u8' in response.url.lower() or 'mpegurl' in ct
                if candidate:
                    result['manifest_candidates'].append({'url': response.url, 'http_status': response.status})
                # Include text API responses: HLS endpoints need not have .m3u8 suffixes.
                text_response = any(t in ct for t in ('text/', 'json', 'mpegurl'))
                if not (candidate or (request.resource_type in ('fetch', 'xhr') and text_response)):
                    return
                if not 200 <= response.status < 300:
                    return
                if int(response.headers.get('content-length', '0')) > 1_000_000:
                    return
                body = await asyncio.wait_for(response.text(), 5)
                if len(body) > 1_000_000:
                    return
                manifest = parse_manifest(body, response.url)
                if manifest and response.url not in seen_manifests:
                    seen_manifests.add(response.url)
                    manifest['http_status'] = response.status
                    manifest['frame_url'] = request.frame.url
                    if manifest['drm_indicated']:
                        drm_seen = True
                        result['status'] = 'drm_detected'
                    result['manifests'].append(manifest)
            except Exception as exc:
                result['errors'].append({'stage': 'response', 'message': str(exc)[:300]})

        def on_response(response):
            task = asyncio.create_task(inspect(response))
            pending.add(task)
            task.add_done_callback(pending.discard)

        context.on('response', on_response)
        # Do not interact with advertising popups.
        async def close_popup(popup):
            if popup != page:
                await popup.close()
        context.on('page', close_popup)
        try:
            response = await page.goto(url, wait_until='domcontentloaded', timeout=45000)
            result['http_status'] = response.status if response else None
            deadline = asyncio.get_running_loop().time() + seconds
            while asyncio.get_running_loop().time() < deadline:
                if drm_seen or result['status'] == 'access_blocked':
                    break
                for frame in list(page.frames):
                    frame_urls.add(frame.url)
                    if frame in blocked_frames:
                        continue
                    try:
                        body_text = (await frame.locator('body').inner_text(timeout=1000))[:12000].lower()
                        title = (await frame.title()).lower()
                        if any(marker in body_text or marker in title for marker in BLOCK_MARKERS):
                            blocked_frames.add(frame)
                            result['status'] = 'access_blocked'
                            break
                        script_urls.update(await frame.locator('script[src]').evaluate_all('(nodes) => nodes.map(n => n.src)'))
                        for selector in PLAY_SELECTORS:
                            key = (frame, selector)
                            if key in clicked:
                                continue
                            button = frame.locator(selector).first
                            if await button.count() and await button.is_visible():
                                clicked.add(key)
                                await button.click(timeout=2000)
                                result['interactions'].append({'frame_url': frame.url, 'selector': selector})
                                break
                    except Exception:
                        # Frames can navigate or detach while the player initializes.
                        continue
                await page.wait_for_timeout(1000)
            if pending:
                done, waiting = await asyncio.wait(pending, timeout=8)
                for task in waiting:
                    task.cancel()
                await asyncio.gather(*waiting, return_exceptions=True)
            if result['status'] not in ('access_blocked', 'drm_detected'):
                result['status'] = 'found' if result['manifests'] else 'not_found'
            result['title'] = await page.title()
            result['body_preview'] = (await page.locator('body').inner_text(timeout=2000))[:1500]
            await page.screenshot(path=str(output / 'page.png'), timeout=5000)
        except Exception as exc:
            result['status'] = 'error'
            result['errors'].append({'stage': 'navigation', 'message': str(exc)[:500]})
        finally:
            result['frames'] = sorted(frame_urls | {frame.url for frame in page.frames})
            result['scripts'] = sorted(script_urls)
            await context.close()
            await browser.close()
    # Only emit usable candidates when no access or DRM boundary was observed.
    urls = [m['url'] for m in result['manifests']] if result['status'] == 'found' else []
    (output / 'result.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    (output / 'm3u8-urls.txt').write_text('\n'.join(urls) + ('\n' if urls else ''), encoding='utf-8')
    summary = f"HLS probe: {result['status']}; verified manifests: {len(urls)}. See hls-probe artifact."
    print(summary)
    return 0 if result['status'] == 'found' else 2


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default=DEFAULT_URL)
    parser.add_argument('--output', type=Path, default=Path('hls-probe-results'))
    parser.add_argument('--seconds', type=int, default=45)
    args = parser.parse_args()
    target = urlsplit(args.url)
    if target.scheme != 'https' or not target.hostname or target.username or target.password:
        parser.error('Provide a public HTTPS page URL without embedded credentials.')
    if not 5 <= args.seconds <= 120:
        parser.error('--seconds must be between 5 and 120')
    raise SystemExit(asyncio.run(probe(args.url, args.output, args.seconds)))


if __name__ == '__main__':
    main()
