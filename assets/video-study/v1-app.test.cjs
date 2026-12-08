const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const app = read("assets/video-study/v1-app.js");
const html = read("assets/video-study/index.html");
const bridge = read("extensions/bili-subtitle-bridge/bridge.js");
const frame = read("extensions/bili-subtitle-bridge/bili-frame.js");
const manifest = JSON.parse(read("extensions/bili-subtitle-bridge/manifest.json"));
const localDev = read("scripts/local-dev.cjs");

test("Video Study app script parses", () => {
  assert.doesNotThrow(() => new Function(app));
});

test("all statically referenced app element IDs exist exactly once", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const refs = [...new Set([...app.matchAll(/\$\("([^"]+)"\)/g)].map(m => m[1]))];
  assert.equal(new Set(ids).size, ids.length, "duplicate HTML id");
  assert.deepEqual(refs.filter(id => !ids.includes(id)), []);
});

test("media core is loaded once and before the app", () => {
  const core = [...html.matchAll(/<script[^>]+src="[^"]*v1-media-core\.js[^"]*"/g)];
  assert.equal(core.length, 1);
  assert.ok(html.indexOf("v1-media-core.js") < html.indexOf("v1-app.js"));
});

test("direct and Bilibili playback share one time-control path", () => {
  assert.doesNotMatch(app, /\bmediaMode\b/);
  assert.match(app, /function currentTime\(\)/);
  assert.match(app, /!mediaPlaying&&currentTime\(\)>=c\.end_ms/);
  assert.match(app, /biliFrame\.addEventListener\("load"/);
  assert.match(app, /bilibili_url:sourceUrl/);
  assert.match(app, /M\\.mergeEnglishCues/);
  assert.match(app, /function importedHighlights/);
});

test("subtitle ingestion and draft export controls are connected", () => {
  assert.match(html, /id="fetchBiliCC"/);
  assert.match(html, /id="fetchHlsCC"/);
  assert.match(html, /id="fetchVsub"/);
  assert.match(html, /id="exportCourseDraft"/);
  assert.match(app, /async function fetchBiliSubtitles\(/);
  assert.match(app, /async function fetchVsub\(/);
  assert.match(app, /async function fetchHlsSubtitles\(/);
  assert.match(app, /function exportCourseDraft\(/);
});

test("local Netlify Dev keeps network access for subtitle functions", () => {
  assert.doesNotMatch(localDev, /--offline/);
  assert.match(localDev, /process\.loadEnvFile\(\x27\.env\x27\)/);
});

test("Bilibili extension uses one message marker and restricts allowed origins", () => {
  for (const source of [app, bridge, frame]) assert.ok(source.includes("YQX_BILI_BRIDGE_V1"));
  for (const origin of ["https://yqxxyy.netlify.app", "http://localhost:8888", "http://127.0.0.1:8888"]) {
    assert.ok(manifest.host_permissions.some(x => x.startsWith(origin)));
    assert.ok(bridge.includes(origin));
    assert.ok(frame.includes(origin));
  }
});
