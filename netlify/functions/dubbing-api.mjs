import { randomUUID } from "node:crypto";
import {
  createStore,
  env,
  poneURL,
  validId,
  validateCues,
} from "../lib/dubbing.mjs";
import { verifyAdmin } from "../lib/dubbing.mjs";
const privateKey = (id) => `_dubbing/jobs/${id}.json`;
const publicKey = (id) => `data/dubbing/materials/${id}.json`;
export async function handleDubbing(
  req,
  { storeFactory = createStore, auth = verifyAdmin, fetcher = fetch } = {},
) {
  const json = (v, status = 200) =>
    Response.json(v, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  try {
    const url = new URL(req.url),
      action = url.searchParams.get("action") || "catalog";
    if (!["GET", "POST"].includes(req.method))
      return json({ error: "Method not allowed" }, 405);
    if (req.method === "GET" && ["catalog", "material"].includes(action)) {
      const store = storeFactory();
      if (action === "material") {
        const id = url.searchParams.get("id");
        if (!validId(id)) return json({ error: "材料编号无效" }, 400);
        const row = await store.get(publicKey(id));
        return row
          ? json(row.value)
          : json({ error: "材料不存在或尚未发布" }, 404);
      }
      const listing = await store.list(
        "data/dubbing/materials/",
        url.searchParams.get("cursor") || "",
      );
      const rows = await Promise.all(
        listing.keys
          .filter((k) =>
            /^data\/dubbing\/materials\/[a-f0-9]{32}\.json$/.test(k),
          )
          .map((k) => store.get(k)),
      );
      return json({
        items: rows.filter(Boolean).map(({ value: j }) => ({
          id: j.id,
          title: j.title,
          duration: j.duration,
          sentences: j.cues.length,
          updated: j.updated,
        })),
        cursor: listing.cursor,
      });
    }
    const user = await auth(req, fetcher),
      store = storeFactory();
    if (req.method === "GET") {
      if (action === "jobs") {
        const listing = await store.list(
          "_dubbing/jobs/",
          url.searchParams.get("cursor") || "",
        );
        const rows = await Promise.all(
          listing.keys
            .filter((k) => /^_dubbing\/jobs\/[a-f0-9]{32}\.json$/.test(k))
            .map((k) => store.get(k)),
        );
        return json({
          items: rows
            .filter(Boolean)
            .map(({ value: j }) => ({
              id: j.id,
              title: j.title,
              state: j.state,
              progress: j.progress,
              message: j.message,
              updated: j.updated,
            }))
            .sort((a, b) => b.updated.localeCompare(a.updated)),
          cursor: listing.cursor,
        });
      }
      const id = url.searchParams.get("id");
      if (!validId(id)) throw Error("任务编号无效");
      const row = await store.get(privateKey(id));
      return row ? json(row.value) : json({ error: "任务不存在" }, 404);
    }
    if (Number(req.headers.get("content-length")) > 3_000_000)
      throw Error("请求过大");
    const raw = await req.text();
    if (raw.length > 3_000_000) throw Error("请求过大");
    const body = JSON.parse(raw);
    if (action === "create") {
      const title = String(body.title || "")
        .trim()
        .slice(0, 200);
      if (!title) throw Error("请填写材料标题");
      const id = randomUUID().replaceAll("-", ""),
        now = new Date().toISOString();
      const job = {
        id,
        title,
        original: poneURL(body.original),
        muted: poneURL(body.muted),
        prompt: String(body.prompt || "").slice(0, 800),
        state: "created",
        progress: 0,
        message: "等待开始",
        revision: 0,
        created: now,
        updated: now,
        owner: user.id,
      };
      await store.put(privateKey(id), job);
      return json(job);
    }
    if (!validId(body.id)) throw Error("任务编号无效");
    const row = await store.get(privateKey(body.id));
    if (!row) return json({ error: "任务不存在" }, 404);
    const job = row.value,
      now = new Date().toISOString();
    if (action === "start") {
      const stale =
        ["queued", "running"].includes(job.state) &&
        Date.now() - Date.parse(job.updated) > 60 * 60 * 1000;
      if (
        !["created", "failed", "needs_review", "interrupted"].includes(
          job.state,
        ) &&
        !stale
      )
        throw Error("当前任务不可重试；运行中的任务需等待，超过一小时可重试");
      const gh = env("DUBBING_GITHUB_TOKEN"),
        ref = env("DUBBING_WORKFLOW_REF") || "main";
      Object.assign(job, {
        state: "queued",
        progress: job.progress || 0,
        message: gh
          ? "等待 GitHub 云端处理"
          : "已排队，等待云端自动领取（通常数分钟，繁忙时可能延迟）",
        updated: now,
        sync_ack: !!(body.ack || job.sync_ack),
        attempt: randomUUID().replaceAll("-", ""),
      });
      const etag = await store.put(privateKey(job.id), job, row.etag);
      try {
        const queueKey = `_dubbing/queue/${job.id}.json`,
          oldQueue = await store.get(queueKey);
        await store.put(
          queueKey,
          { id: job.id, attempt: job.attempt, created: now },
          oldQueue?.etag,
        );
      } catch (e) {
        job.state = "failed";
        job.message = "队列保存失败，请重试";
        await store.put(privateKey(job.id), job, etag);
        throw e;
      }
      if (!gh) return json(job);
      const r = await fetcher(
        "https://api.github.com/repos/xiangleimomo/yqxyy-r2/actions/workflows/dubbing-process.yml/dispatches",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + gh,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ref,
            inputs: { job_id: job.id, attempt: job.attempt },
          }),
          signal: AbortSignal.timeout(15000),
          redirect: "error",
        },
      );
      if (!r.ok) {
        job.state = "failed";
        job.message = `云端任务启动失败 (${r.status})，请检查令牌权限及工作流是否已合并`;
        await store.put(privateKey(job.id), job, etag);
        return json({ error: job.message }, 502);
      }
      return json(job);
    }
    if (action === "save" || action === "publish") {
      if (job.state !== "ready") throw Error("请先完成字幕识别");
      if (body.revision !== job.revision)
        throw Error("内容已被其他窗口修改，请刷新后再保存");
      if (action === "save") {
        job.cues = validateCues(body.cues, job.check.muted.duration);
        job.revision++;
        job.updated = now;
        await store.put(privateKey(job.id), job, row.etag);
        return json(job);
      }
      if (!job.cues?.length) throw Error("没有字幕，无法发布");
      const old = await store.get(publicKey(job.id));
      const material = {
        id: job.id,
        title: job.title,
        original: job.original,
        muted: job.muted,
        duration: job.check.muted.duration,
        cues: validateCues(job.cues, job.check.muted.duration),
        updated: now,
        revision: job.revision,
      };
      await store.put(publicKey(job.id), material, old?.etag);
      return json({ ok: true, id: job.id });
    }
    return json({ error: "未知操作" }, 400);
  } catch (e) {
    return json({ error: e.message || "服务暂不可用" }, 400);
  }
}
export default handleDubbing;
