import { AwsClient } from "aws4fetch";
export const env = (name) =>
  globalThis.Netlify?.env?.get(name) ?? globalThis.process?.env?.[name];
export const validId = (id) => /^[a-f0-9]{32}$/.test(id || "");
export function poneURL(value) {
  if (
    typeof value !== "string" ||
    !/^https:\/\/u\.pone\.rs\/[A-Za-z0-9]+\.mp4$/i.test(value)
  )
    throw Error("请填写 Pone 返回的 https://u.pone.rs/...mp4 视频直链");
  return value;
}
export function validateCues(cues, duration) {
  if (
    !Array.isArray(cues) ||
    cues.length > 50000 ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    throw Error("字幕数据无效");
  let previous = 0;
  return cues.map((c, i) => {
    const start = Number(c.start),
      end = Number(c.end),
      text = String(c.text ?? "").trim();
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end > duration + 0.05 ||
      start < previous - 0.001 ||
      !text ||
      text.length > 5000
    )
      throw Error(`第 ${i + 1} 句时间、重叠或文字无效`);
    previous = end;
    return {
      start: Math.round(start * 1000) / 1000,
      end: Math.round(end * 1000) / 1000,
      text: text.replaceAll("-->", "→"),
    };
  });
}
export function subtitles(cues, format = "srt") {
  const stamp = (t) => {
    let n = Math.round(t * 1000);
    const h = Math.floor(n / 3600000);
    n %= 3600000;
    const m = Math.floor(n / 60000);
    n %= 60000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(Math.floor(n / 1000)).padStart(2, "0")}${format === "vtt" ? "." : ","}${String(n % 1000).padStart(3, "0")}`;
  };
  return (
    (format === "vtt" ? "WEBVTT\n\n" : "") +
    cues
      .map(
        (c, i) =>
          (format === "srt" ? `${i + 1}\n` : "") +
          `${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}`,
      )
      .join("\n\n") +
    "\n"
  );
}
export function createStore(fetcher = fetch) {
  const endpoint = env("R2_ENDPOINT"),
    bucket = env("R2_BUCKET");
  if (
    !/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/?$/.test(
      endpoint || "",
    ) ||
    !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket || "")
  )
    throw Error("R2 配置缺失或无效");
  const accessKeyId =
      env("DUBBING_R2_ACCESS_KEY_ID") || env("R2_ACCESS_KEY_ID"),
    secretAccessKey =
      env("DUBBING_R2_SECRET_ACCESS_KEY") || env("R2_SECRET_ACCESS_KEY");
  if (!accessKeyId || !secretAccessKey)
    throw Error("尚未配置趣配音专用 R2 读写凭据");
  const signer = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "auto",
  });
  async function request(key = "", options = {}) {
    if (key.split("/").some((x) => x === ".." || x === "." || x.includes("\\")))
      throw Error("Invalid object key");
    const url = new URL(
      "/" +
        [bucket, ...key.split("/").filter(Boolean)]
          .map(encodeURIComponent)
          .join("/"),
      endpoint,
    );
    if (options.query)
      for (const [k, v] of Object.entries(options.query))
        url.searchParams.set(k, v);
    const req = await signer.sign(url, {
      method: options.method || "GET",
      body: options.body,
      headers: options.headers,
      signal: AbortSignal.timeout(18000),
    });
    return fetcher(req, { redirect: "error", cache: "no-store" });
  }
  return {
    async get(key) {
      const r = await request(key);
      if (r.status === 404) return null;
      if (!r.ok) throw Error(`R2 读取失败 (${r.status})`);
      return { value: await r.json(), etag: r.headers.get("etag") };
    },
    async put(key, value, etag) {
      const headers = { "Content-Type": "application/json" };
      if (etag) headers["If-Match"] = etag;
      else headers["If-None-Match"] = "*";
      const r = await request(key, {
        method: "PUT",
        headers,
        body: JSON.stringify(value),
      });
      if (r.status === 412 || r.status === 409)
        throw Error("任务已被更新，请刷新后重试");
      if (!r.ok) throw Error(`R2 保存失败 (${r.status})`);
      return r.headers.get("etag");
    },
    async list(prefix, cursor = "") {
      const r = await request("", {
        query: {
          "list-type": "2",
          prefix,
          "max-keys": "50",
          ...(cursor ? { "continuation-token": cursor } : {}),
        },
      });
      if (!r.ok) throw Error(`R2 目录读取失败 (${r.status})`);
      const xml = await r.text();
      const decode = (s) =>
        s
          .replaceAll("&amp;", "&")
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">")
          .replaceAll("&quot;", '"')
          .replaceAll("&apos;", "'");
      return {
        keys: [...xml.matchAll(/<Key>(.*?)<\/Key>/gs)].map((m) => decode(m[1])),
        cursor: decode(
          xml.match(
            /<NextContinuationToken>(.*?)<\/NextContinuationToken>/s,
          )?.[1] || "",
        ),
      };
    },
  };
}
export async function verifyAdmin(req, fetcher = fetch) {
  const authorization = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/.test(authorization)) throw Error("请先登录管理员账号");
  const url = env("SUPABASE_URL") || "https://aswyecjfjayvrlijmwzl.supabase.co";
  const apikey =
    env("SUPABASE_PUBLISHABLE_KEY") ||
    "sb_publishable_cvYDFPLXXh8GsjghlxT34w_g8js-pZ6";
  const r = await fetcher(url + "/auth/v1/user", {
    headers: { authorization, apikey },
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });
  if (!r.ok) throw Error("登录过期，请重新登录");
  const user = await r.json();
  if (!user.id || user.app_metadata?.site_admin !== true)
    throw Error("仅管理员可以制作和发布配音材料");
  return user;
}
