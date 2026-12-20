// Exercises the repository's real lesson renderer with a simulated WebKit message channel.
// All requests are served in memory. No network account, published content or storage is changed.
const engine = process.env.WEBKIT ? require('playwright').webkit : require('playwright').chromium;
const fs = require('node:fs');
const assert = require('node:assert/strict');

async function check() {
  const browser = await engine.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const script = fs.readFileSync(process.argv[2] || 'js/app.js', 'utf8').replace(/App\.start\(\);\s*$/, '');
    await page.route('**/*', route => route.fulfill({contentType:'text/html', body:'<main id="app"></main>'}));
    await page.goto('https://yqxxyy.netlify.app/#/series/three-kingdoms');
    await page.addScriptTag({path:'js/guest-content.js'});
    await page.addScriptTag({ content: script });
    await page.evaluate(() => {
      window.sent = [];
      window.webkit = { messageHandlers: { study: { postMessage(raw) { sent.push(JSON.parse(raw)); } } } };
      window.result = (kind, position, ended = false, id = sent.at(-1)?.id) =>
        dispatchEvent(new CustomEvent('iosStudyResult', { detail: { id, kind, position, ended } }));
      const series = {seriesTitleZh:'试听', level:5};
      const ep = {episodeId:1, status:'published', title:'First lesson', modules: {read:true},
        video:{hlsUrl:'https://cdn.littlefox.com/test/stream.m3u8',hls720Url:'/data/test/720.m3u8'},
        subtitleTracks:{englishChinese:'/data/three-kingdoms/bilingual/001.vtt',english:'/data/three-kingdoms/001.vtt'}};
      const ep2 = {...ep, episodeId:2};
      App.cache['data/three-kingdoms/series.json'] = series;
      App.cache['data/three-kingdoms/episodes.json'] = [ep, ep2];
      window.renderLesson = (tab='watch', item=ep) => {
        const data = {seriesId:'three-kingdoms',episodeId:item.episodeId,series,ep:item};
        App.el().innerHTML = App.lessonPanel(tab, data);
      };
      renderLesson();
    });
    await page.addScriptTag({path:'ios/English/StudyBridge.js'});
    const study = page.locator('[data-ios-study]');
    assert.equal(await study.count(), 1);
    await study.click();
    const packet = await page.evaluate(() => sent[0]);
    assert.equal(packet.sources.length,2);
    assert.equal(packet.tracks.length,2);
    assert.ok(packet.tracks[0].endsWith('/bilingual/001.vtt'));
    assert.equal(packet.position,0);
    await page.evaluate(() => { result('opened',0); result('progress',45,true,'wrong'); result('closed',19.5); });
    assert.equal(await page.evaluate(() => App.episodeProgress('three-kingdoms',1).modules.watch), undefined);
    await page.evaluate(() => renderLesson());
    await study.click();
    assert.equal(await page.evaluate(() => sent.at(-1).position), 19.5);
    await page.evaluate(() => { result('opened',0); result('progress',65,true); result('closed',65,true); });
    assert.equal(await page.evaluate(() => App.episodeProgress('three-kingdoms',1).modules.watch), true);
    await page.evaluate(() => renderLesson('listenRead'));
    assert.equal(await page.locator('audio.hls-audio-player').count(),1);
    assert.equal(await page.locator('video, [data-ios-study]').count(),0);
    await page.evaluate(() => renderLesson('watch', App.cache['data/three-kingdoms/episodes.json'][1]));
    await study.click();
    assert.equal(await page.evaluate(() => sent.length),2,'locked episode must not open');
    for (const path of ['https://cdn.littlefox.com.attacker.invalid/v.mp4', 'http://cdn.littlefox.com/v.mp4']) {
      await page.evaluate(hlsUrl => renderLesson('watch',{episodeId:1,video:{hlsUrl}}),path);
      assert.equal(await study.count(),0);
    }
    await page.evaluate(() => renderLesson('watch',{episodeId:1,video:{hlsUrl:'/data/f.mp4',clipStart:5,clipEnd:8}}));
    assert.equal(await study.count(),0);
    await page.evaluate(() => renderLesson());
    await study.click();
    await page.evaluate(() => { window.SFCloud={user:{id:'another'}}; result('closed',77); });
    assert.equal(await page.evaluate(() => localStorage.getItem('ios-watch-v1:guest:three-kingdoms:1')), '0');
    assert.deepEqual(errors,[]);
    console.log('PASS · Watch, bilingual first, resume, completion, audio only, lock, origins, clips, owner change');
  } finally { await browser.close(); }
}
check().catch(e => { console.error(e); process.exitCode=1; });
