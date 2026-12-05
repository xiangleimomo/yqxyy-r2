import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";
import { handleDubbing } from "../netlify/functions/dubbing-api.mjs";
const root = process.cwd(),
  id = "a".repeat(32),
  rows = new Map();
let serial = 0;
const store = {
  async get(key) {
    return rows.has(key) ? structuredClone(rows.get(key)) : null;
  },
  async put(key, value, etag) {
    const old = rows.get(key);
    if (old && old.etag !== etag) throw Error("Conflict");
    const next = String(++serial);
    rows.set(key, { value: structuredClone(value), etag: next });
    return next;
  },
  async list(prefix) {
    return {
      keys: [...rows.keys()].filter((k) => k.startsWith(prefix)),
      cursor: "",
    };
  },
};
const job = {
  id,
  title: "Browser dubbing fixture",
  state: "ready",
  progress: 100,
  message: "Ready",
  revision: 1,
  updated: new Date().toISOString(),
  original: "https://u.pone.rs/a.mp4",
  muted: "https://u.pone.rs/b.mp4",
  check: { muted: { duration: 2 }, original: { duration: 2 }, warnings: [] },
  cues: [
    { start: 0.2, end: 0.9, text: "Hello Story Fox." },
    { start: 1.1, end: 1.8, text: "Welcome back." },
  ],
};
await store.put("_dubbing/jobs/" + id + ".json", job);
await store.put("data/dubbing/materials/" + id + ".json", {
  ...job,
  duration: 2,
});
const fixtureDir = path.join(root, ".netlify/dubbing-browser");
fs.mkdirSync(fixtureDir, { recursive: true });
if (!fs.existsSync(path.join(fixtureDir, "fixture.mp4"))) {
  const generated = spawnSync(process.env.FFMPEG_EXE || "ffmpeg", [
    "-hide_banner",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=blue:s=320x180:r=24",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=16000",
    "-t",
    "2",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-movflags",
    "+faststart",
    path.join(fixtureDir, "fixture.mp4"),
  ]);
  if (generated.status !== 0)
    throw Error(
      "Set FFMPEG_EXE or install FFmpeg to create browser test fixture.",
    );
}
const harness = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/css/dubbing.css"></head><body><main id="app"></main><script>window.SFCloud={user:{id:'test-user'},isAdmin:()=>true,client:{auth:{getSession:async()=>({data:{session:{access_token:'test'}}})}}};window.STORYFOX_SUPABASE={url:'https://example.com',publishableKey:'test'};</script><script src="/js/dubbing-core.js"></script><script src="/js/dubbing.js"></script><script>const app={el:()=>document.getElementById('app')};function render(){DubbingStudio.cleanup();const p=location.hash.slice(2).split('/');DubbingStudio.render(app,p[1],p[2]);}addEventListener('hashchange',render);render();</script></body></html>`;
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/.netlify/functions/dubbing-api") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      const request = new Request("http://localhost" + req.url, {
        method: req.method,
        headers: req.headers,
        ...(body.length ? { body } : {}),
      });
      const r = await handleDubbing(request, {
        storeFactory: () => store,
        auth: async () => ({ id: "admin" }),
      });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    if (url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(harness);
      return;
    }
    const file = path.join(root, url.pathname);
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": file.endsWith(".css") ? "text/css" : "text/javascript",
    });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(500);
    res.end(e.message);
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
let debugPage;
try {
  const context = await browser.newContext({
    permissions: ["microphone"],
    acceptDownloads: true,
  });
  const page = await context.newPage();
  debugPage = page;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const video = fs.readFileSync(
    path.join(root, ".netlify/dubbing-browser/fixture.mp4"),
  );
  await page.route("https://u.pone.rs/*.mp4", (route) =>
    route.fulfill({
      status: 200,
      contentType: "video/mp4",
      body: video,
      headers: { "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" },
    }),
  );
  const origin = "http://127.0.0.1:" + server.address().port;
  await page.goto(origin + "/#/dubbing");
  await page.getByRole("heading", { name: job.title }).waitFor();
  assert.equal(await page.locator(".dub-card").count(), 1);
  await page.goto(origin + "/#/dubbing/admin");
  await page.getByRole("button", { name: "查看", exact: true }).click();
  await page
    .locator("#dubCues textarea")
    .first()
    .fill("Hello Story Fox revised.");
  await page.locator("#dubSave").click();
  await page.waitForFunction(
    () => document.getElementById("dubDirty")?.textContent === "已保存",
  );
  assert.equal(rows.get("_dubbing/jobs/" + id + ".json").value.revision, 2);
  assert.equal(
    rows.get("data/dubbing/materials/" + id + ".json").value.cues[0].text,
    "Hello Story Fox.",
  );
  await page.locator("#dubPublish").click();
  await page.waitForFunction(() =>
    document.getElementById("dubNotice").textContent.includes("已发布"),
  );
  assert.equal(
    rows.get("data/dubbing/materials/" + id + ".json").value.cues[0].text,
    "Hello Story Fox revised.",
  );
  await page.goto(origin + "/#/dubbing/practice/" + id);
  await page.locator("#dubRecord").waitFor();
  await page.locator("#dubRecord").click();
  await page.waitForFunction(
    () =>
      document
        .getElementById("dubRecordStatus")
        ?.textContent.includes("已保存"),
    { timeout: 15000 },
  );
  assert.equal(await page.evaluate(() => DubbingStudio.takes.size), 1);
  await page.reload();
  await page.waitForFunction(() => window.DubbingStudio?.takes?.size === 1);
  await page.locator("#dubReview").click();
  await page.waitForFunction(() =>
    document.getElementById("dubRecordStatus")?.textContent.includes("回放"),
  );
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#dubDownloadAudio").click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "my-dubbing.wav");
  const saved = await download.path();
  assert.equal(fs.readFileSync(saved).subarray(0, 4).toString(), "RIFF");
  await page.evaluate(() => {
    DubbingStudio.cleanup();
  });
  assert.equal(await page.evaluate(() => DubbingStudio.streams.size), 0);
  assert.equal(await page.evaluate(() => DubbingStudio.reviewContext), null);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: catalog, admin save/publish, real fake-microphone recording, IndexedDB restore, playback, WAV export, cleanup",
  );
  await page.screenshot({
    path: ".netlify/dubbing-browser/practice.png",
    fullPage: true,
  });
  await context.close();
} catch (e) {
  if (debugPage) console.log(await debugPage.locator("body").innerText());
  throw e;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
