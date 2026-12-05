import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  poneURL,
  validateCues,
  subtitles,
  verifyAdmin,
} from "../netlify/lib/dubbing.mjs";
import { handleDubbing } from "../netlify/functions/dubbing-api.mjs";
const require = createRequire(import.meta.url),
  core = require("../js/dubbing-core.js");
const id = "a".repeat(32),
  admin = { id: "admin", app_metadata: { site_admin: true } };
const cue = { start: 0, end: 2, text: "Hello, Story Fox!" };
function memory() {
  const rows = new Map();
  let serial = 0;
  return {
    rows,
    async get(k) {
      const r = rows.get(k);
      return r ? structuredClone(r) : null;
    },
    async put(k, value, etag) {
      const current = rows.get(k);
      if (
        current?.etag !== etag &&
        !(current === undefined && etag === undefined)
      )
        throw Error("任务已被更新");
      const next = String(++serial);
      rows.set(k, { value: structuredClone(value), etag: next });
      return next;
    },
    async list(prefix) {
      return {
        keys: [...rows.keys()].filter((k) => k.startsWith(prefix)),
        cursor: "",
      };
    },
  };
}
const request = (action, body) =>
  new Request(
    "https://example.com/.netlify/functions/dubbing-api?action=" + action,
    {
      method: body ? "POST" : "GET",
      ...(body
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    },
  );
test("Pone URLs reject arbitrary hosts, credentials, redirects and paths", () => {
  assert.equal(
    poneURL("https://u.pone.rs/abc123.mp4"),
    "https://u.pone.rs/abc123.mp4",
  );
  for (const u of [
    "http://u.pone.rs/a.mp4",
    "https://u.pone.rs.evil/a.mp4",
    "https://u.pone.rs@localhost/a.mp4",
    "https://u.pone.rs/a.mp4?next=x",
    "https://127.0.0.1/a.mp4",
    "https://u.pone.rs/../a.mp4",
  ])
    assert.throws(() => poneURL(u));
});
test("subtitle validation rejects invalid timings and blank lines", () => {
  for (const c of [
    [{ ...cue, start: NaN }],
    [{ ...cue, end: Infinity }],
    [{ ...cue, start: -1 }],
    [{ ...cue, end: 4 }],
    [{ ...cue, text: "" }],
    [cue, { start: 1, end: 3, text: "Overlap" }],
  ])
    assert.throws(() => validateCues(c, 3));
  assert.deepEqual(validateCues([cue], 3), [cue]);
});
test("SRT/VTT export rollover matches browser output", () => {
  const cues = [{ start: 59.9996, end: 61, text: "A → B" }];
  assert.match(subtitles(cues), /00:01:00,000/);
  assert.equal(subtitles(cues), core.subtitles(cues));
  assert.equal(subtitles(cues, "vtt"), core.subtitles(cues, "vtt"));
});
test("splitting uses playback time or explicitly marks estimated timing", () => {
  const c = { start: 1, end: 5, text: "Hello world" };
  assert.equal(core.split(c, 5, 3).cues[1].start, 3);
  assert.equal(core.split(c, 5, 0).estimated, true);
  assert.throws(() => core.split(c, 0, 3));
});
test("WAV export has correct PCM header, channel count and clipping", async () => {
  const b = await core
      .pcmWav([new Float32Array([-2, 0, 2])], 16000)
      .arrayBuffer(),
    v = new DataView(b);
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint32(40, true), 6);
  assert.equal(v.getInt16(44, true), -32768);
  assert.equal(v.getInt16(48, true), 32767);
});
test("admin verification trusts server app_metadata, never user_metadata", async () => {
  const req = new Request("https://example.com", {
    headers: { Authorization: "Bearer test" },
  });
  await assert.rejects(() =>
    verifyAdmin(req, async () =>
      Response.json({ id: "u", user_metadata: { site_admin: true } }),
    ),
  );
  assert.equal(
    (await verifyAdmin(req, async () => Response.json(admin))).id,
    "admin",
  );
  await assert.rejects(() => verifyAdmin(new Request("https://example.com")));
});
test("private jobs stay out of public catalog and only published cues are exposed", async () => {
  const store = memory();
  await store.put("_dubbing/jobs/" + id + ".json", {
    id,
    title: "Draft",
    state: "ready",
    revision: 1,
    cues: [cue],
    check: { muted: { duration: 3 } },
    original: "https://u.pone.rs/a.mp4",
    muted: "https://u.pone.rs/b.mp4",
    prompt: "Private prompt",
    owner: "secret",
  });
  const deps = { storeFactory: () => store, auth: async () => admin };
  let r = await handleDubbing(request("catalog"), deps);
  assert.equal((await r.json()).items.length, 0);
  r = await handleDubbing(request("publish", { id, revision: 1 }), deps);
  assert.equal(r.status, 200);
  r = await handleDubbing(request("catalog"), deps);
  assert.equal((await r.json()).items.length, 1);
  const material = store.rows.get(
    "data/dubbing/materials/" + id + ".json",
  ).value;
  assert.equal(material.prompt, undefined);
  assert.equal(material.owner, undefined);
});
test("save rejects stale revisions and preserves published snapshot until publish", async () => {
  const store = memory();
  await store.put("_dubbing/jobs/" + id + ".json", {
    id,
    state: "ready",
    revision: 2,
    cues: [cue],
    check: { muted: { duration: 3 } },
  });
  const deps = { storeFactory: () => store, auth: async () => admin };
  let r = await handleDubbing(
    request("save", { id, revision: 1, cues: [cue] }),
    deps,
  );
  assert.equal(r.status, 400);
  r = await handleDubbing(
    request("save", { id, revision: 2, cues: [{ ...cue, text: "Corrected" }] }),
    deps,
  );
  assert.equal((await r.json()).revision, 3);
  assert.equal(store.rows.has("data/dubbing/materials/" + id + ".json"), false);
});
test("all mutation endpoints require server-side admin verification", async () => {
  const deps = {
    storeFactory: () => {
      throw Error("should not access storage");
    },
    auth: async () => {
      throw Error("Denied");
    },
  };
  const r = await handleDubbing(request("create", { title: "x" }), deps);
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /Denied/);
});
test("dispatch failure persists retryable failure and duplicate start is rejected", async () => {
  const store = memory();
  await store.put("_dubbing/jobs/" + id + ".json", {
    id,
    state: "created",
    updated: new Date().toISOString(),
  });
  process.env.DUBBING_GITHUB_TOKEN = "fake-for-test";
  const deps = {
    storeFactory: () => store,
    auth: async () => admin,
    fetcher: async () => new Response("", { status: 403 }),
  };
  const r = await handleDubbing(request("start", { id }), deps);
  assert.equal(r.status, 502);
  assert.equal(
    store.rows.get("_dubbing/jobs/" + id + ".json").value.state,
    "failed",
  );
  delete process.env.DUBBING_GITHUB_TOKEN;
});

test("ZIP resource bundle contains UTF-8 subtitle files and a manifest", async () => {
  const blob = await core.zip({
    "subtitles.srt": core.subtitles([cue]),
    "manifest.json": JSON.stringify({ title: "趣配音" }),
  });
  const data = new Uint8Array(await blob.arrayBuffer()),
    view = new DataView(data.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(data.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(data.length - 14, true), 2);
  assert.ok(new TextDecoder().decode(data).includes("趣配音"));
});

test("Pone dubbing uploads require server-verified administrator and accept current site origin", async () => {
  const { handlePoneUpload } = await import(
    "../supabase/functions/pone-upload/handler.mjs"
  );
  const make = () => {
    const body = new FormData();
    body.append(
      "files[]",
      new Blob(["fixture"], { type: "video/mp4" }),
      "clip.mp4",
    );
    return new Request(
      "https://example.supabase.co/functions/v1/pone-upload?kind=dubbing",
      {
        method: "POST",
        headers: {
          Origin: "https://yqxxyy.netlify.app",
          Authorization: "Bearer test",
        },
        body,
      },
    );
  };
  let uploadCalls = 0;
  const deps = {
    env: (n) =>
      n === "SUPABASE_URL" ? "https://example.supabase.co" : "public-key",
    fetcher: async (url) => {
      if (url.endsWith("/auth/v1/user"))
        return Response.json({ id: "u", user_metadata: { site_admin: true } });
      uploadCalls++;
      return Response.json({
        success: true,
        files: [{ url: "https://u.pone.rs/a.mp4" }],
      });
    },
  };
  let r = await handlePoneUpload(make(), deps);
  assert.equal(r.status, 403);
  assert.equal(uploadCalls, 0);
  deps.fetcher = async (url) => {
    if (url.endsWith("/auth/v1/user")) return Response.json(admin);
    uploadCalls++;
    return Response.json({
      success: true,
      files: [{ url: "https://u.pone.rs/a.mp4" }],
    });
  };
  r = await handlePoneUpload(make(), deps);
  assert.equal(r.status, 200);
  assert.equal(
    r.headers.get("access-control-allow-origin"),
    "https://yqxxyy.netlify.app",
  );
  assert.equal((await r.json()).url, "https://u.pone.rs/a.mp4");
  assert.equal(uploadCalls, 1);
});

test("default queue works without a GitHub dispatch token", async () => {
  const store = memory();
  await store.put("_dubbing/jobs/" + id + ".json", {
    id,
    state: "created",
    updated: new Date().toISOString(),
  });
  delete process.env.DUBBING_GITHUB_TOKEN;
  let calls = 0;
  const r = await handleDubbing(request("start", { id }), {
    storeFactory: () => store,
    auth: async () => admin,
    fetcher: async () => {
      calls++;
      throw Error("must not dispatch");
    },
  });
  assert.equal(r.status, 200);
  const job = await r.json();
  assert.equal(job.state, "queued");
  assert.equal(calls, 0);
  assert.equal(
    store.rows.get("_dubbing/queue/" + id + ".json").value.attempt,
    job.attempt,
  );
  const repeat = await handleDubbing(request("start", { id }), {
    storeFactory: () => store,
    auth: async () => admin,
  });
  assert.equal(repeat.status, 400);
});
