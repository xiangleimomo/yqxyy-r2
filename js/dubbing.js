(function () {
  "use strict";
  const D = {
    generation: 0,
    urls: new Set(),
    streams: new Set(),
    audios: new Set(),
    timers: new Set(),
    cues: [],
    dirty: false,
    recording: false,
    e(v) {
      const n = document.createElement("span");
      n.textContent = String(v ?? "");
      return n.innerHTML.replaceAll('"', "&quot;");
    },
    owner() {
      return window.SFCloud?.user?.id || "guest";
    },
    async api(action, body, id, cursor) {
      const q = new URLSearchParams({ action });
      if (id) q.set("id", id);
      if (cursor) q.set("cursor", cursor);
      const headers = {};
      if (!["catalog", "material"].includes(action)) {
        const { data } =
          (await window.SFCloud?.client?.auth.getSession()) || {};
        if (!data?.session) throw Error("请先登录管理员账号");
        headers.Authorization = "Bearer " + data.session.access_token;
      }
      if (body) headers["Content-Type"] = "application/json";
      const r = await fetch("/.netlify/functions/dubbing-api?" + q, {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(45000),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "服务暂不可用");
      return data;
    },
    node(id) {
      return document.getElementById(id);
    },
    notice(text) {
      const n = this.node("dubNotice");
      if (n) n.textContent = text;
    },
    async action(button, fn) {
      if (button.disabled) return;
      button.disabled = true;
      const run = this.generation;
      try {
        await fn();
      } catch (e) {
        if (run === this.generation) this.notice(e.message);
      } finally {
        if (button.isConnected)
          button.disabled = button.id === "dubRecord" && this.recording;
      }
    },
    cleanup() {
      this.stopPlayback();
      this.generation++;
      clearInterval(this.poll);
      this.poll = null;
      this.recording = false;
      this.playbackAll = false;
      this.clipEnd = null;
      this.job = null;
      this.dirty = false;
      this.recorder?.state === "recording" && this.recorder.stop();
      this.recorder = null;
      this.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      this.streams.clear();
      this.audios.forEach((a) => {
        a.pause();
        a.src = "";
      });
      this.audios.clear();
      this.urls.forEach((u) => URL.revokeObjectURL(u));
      this.urls.clear();
      this.timers.forEach((t) => clearTimeout(t));
      this.timers.clear();
      document.querySelectorAll(".dub-page video").forEach((v) => {
        v.pause();
        v.removeAttribute("src");
        v.load();
      });
    },
    url(blob) {
      const u = URL.createObjectURL(blob);
      this.urls.add(u);
      return u;
    },
    download(blob, name) {
      const u = this.url(blob),
        a = document.createElement("a");
      a.href = u;
      a.download = name;
      a.click();
    },
    async render(app, mode, id) {
      this.app = app;
      this.user = this.owner();
      const run = this.generation;
      app.el().innerHTML = `<section class="dub-page"><header class="dub-heading"><div><h1>趣配音 · Dubbing Studio</h1><p>听原声，练一句，用自己的声音演绎故事。</p></div><div><a class="btn secondary" href="#/dubbing">配音材料</a> ${window.SFCloud?.isAdmin?.() ? '<a class="btn" href="#/dubbing/admin">制作材料</a>' : ""}</div></header><p id="dubNotice" class="dub-status" role="status"></p><div id="dubContent">正在加载…</div></section>`;
      try {
        if (mode === "admin") {
          if (!window.SFCloud?.isAdmin?.()) throw Error("请先登录管理员账号");
          await this.admin(run);
        } else if (mode === "practice" && id) {
          const m = await this.api("material", undefined, id);
          if (run === this.generation) await this.practice(m, run);
        } else {
          await this.catalog(run);
        }
      } catch (e) {
        if (run === this.generation) {
          this.node("dubContent").textContent = "";
          this.notice(e.message);
        }
      }
    },
    async catalog(run, cursor = "", append = false) {
      const data = await this.api("catalog", undefined, undefined, cursor);
      if (run !== this.generation) return;
      if (!append)
        this.node("dubContent").innerHTML =
          '<div class="dub-cards" id="dubCards"></div><div id="dubMore"></div>';
      const cards = this.node("dubCards");
      for (const m of data.items) {
        const a = document.createElement("a");
        a.className = "dub-card";
        a.href = "#/dubbing/practice/" + m.id;
        a.innerHTML = `<span>🎙 配音练习</span><h2>${this.e(m.title)}</h2><p>${m.sentences} 句 · ${Math.ceil(m.duration)} 秒</p><span>开始听读和配音 →</span>`;
        cards.append(a);
      }
      if (!cards.children.length)
        cards.textContent = "还没有发布的配音材料，管理员可以先制作一份。";
      this.node("dubMore").replaceChildren();
      if (data.cursor) {
        const b = document.createElement("button");
        b.className = "btn secondary";
        b.textContent = "加载更多";
        b.onclick = () =>
          this.action(b, () => this.catalog(run, data.cursor, true));
        this.node("dubMore").append(b);
      }
    },
    async upload(file, status, run) {
      if (!/\.mp4$/i.test(file.name) || file.size > 1024 ** 3)
        throw Error("请选择不超过 1 GiB 的 MP4");
      const { data } = await window.SFCloud.client.auth.getSession();
      if (!data?.session) throw Error("请重新登录");
      const body = new FormData();
      body.append("files[]", file, file.name);
      return new Promise((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open(
          "POST",
          window.STORYFOX_SUPABASE.url +
            "/functions/v1/pone-upload?kind=dubbing",
        );
        x.timeout = 140000;
        x.responseType = "json";
        x.setRequestHeader(
          "Authorization",
          "Bearer " + data.session.access_token,
        );
        x.setRequestHeader("apikey", window.STORYFOX_SUPABASE.publishableKey);
        x.upload.onprogress = (e) => {
          if (run === this.generation)
            status.textContent = `正在上传 ${file.name} · ${e.lengthComputable ? Math.min(99, Math.round((e.loaded / e.total) * 100)) + "%" : "连接中"}`;
        };
        x.onload = () =>
          x.status === 200 && x.response?.url
            ? resolve(x.response.url)
            : reject(
                Error(
                  x.response?.error || "上传失败。可在 pone.rs 上传后粘贴直链",
                ),
              );
        x.onerror = x.ontimeout = () =>
          reject(Error("上传超时或网络异常。可在 pone.rs 上传后粘贴直链"));
        x.send(body);
      });
    },
    async admin(run) {
      this.node("dubContent").innerHTML =
        `<section class="dub-panel"><h2>上传配音材料</h2><label>英文专有名词提示<textarea id="dubPrompt" rows="2" placeholder="例如：Pone, Story Fox, Alexander…"></textarea></label><div class="dub-pair"><label>原声 MP4（可批量选择）<input type="file" id="dubOriginals" accept=".mp4" multiple></label><label>消音 MP4（可批量选择）<input type="file" id="dubMuteds" accept=".mp4" multiple></label></div><div id="dubPairs"></div><p class="dub-note">每份材料最长 30 分钟。视频上传 Pone，原文件不修改；云端仅向 Groq 发送原声提取的音频。上传超时可使用下面的直链方式。</p><button class="btn" id="dubUpload">上传并批量识别</button><p id="dubUploadStatus" class="dub-status"></p><details><summary>已上传到 Pone？粘贴两份视频直链</summary><label>材料标题<input id="dubTitle" maxlength="200"></label><label>原声视频<input id="dubOriginalURL" type="url" placeholder="https://u.pone.rs/…mp4"></label><label>消音视频<input id="dubMutedURL" type="url" placeholder="https://u.pone.rs/…mp4"></label><button id="dubCreate" class="btn secondary">登记并开始识别</button></details></section><section class="dub-panel"><h2>制作任务</h2><div id="dubJobs"></div><div id="dubJobsMore"></div></section><div id="dubEditor"></div>`;
      const pairing = () => {
        const a = [...this.node("dubOriginals").files],
          b = [...this.node("dubMuteds").files];
        const root = this.node("dubPairs");
        root.replaceChildren();
        a.forEach((file, i) => {
          const row = document.createElement("div");
          row.className = "dub-upload-row";
          const label = document.createElement("span");
          label.textContent = `${i + 1}. 原声：${file.name}`;
          const select = document.createElement("select");
          select.dataset.pair = i;
          select.setAttribute("aria-label", `为 ${file.name} 选择消音文件`);
          b.forEach((f, j) =>
            select.add(new Option(f.name, j, false, i === j)),
          );
          row.append(label, select);
          root.append(row);
        });
      };
      this.node("dubOriginals").onchange = pairing;
      this.node("dubMuteds").onchange = pairing;
      this.node("dubUpload").onclick = (e) =>
        this.action(e.currentTarget, async () => {
          const a = [...this.node("dubOriginals").files],
            b = [...this.node("dubMuteds").files],
            pairs = [...document.querySelectorAll("[data-pair]")].map(
              (s) => +s.value,
            );
          if (
            !a.length ||
            a.length !== b.length ||
            new Set(pairs).size !== a.length
          )
            throw Error(
              "请选同样数量的两种视频，并为每份原声匹配不同的消音文件",
            );
          const status = this.node("dubUploadStatus");
          for (let i = 0; i < a.length; i++) {
            if (run !== this.generation || this.owner() !== this.user) return;
            const key =
              "dub-upload:" +
              this.user +
              ":" +
              [
                a[i].name,
                a[i].size,
                a[i].lastModified,
                b[pairs[i]].name,
                b[pairs[i]].size,
                b[pairs[i]].lastModified,
              ].join(":");
            let saved = {};
            try {
              saved = JSON.parse(localStorage.getItem(key) || "{}");
            } catch {}
            if (!saved.original) {
              saved.original = await this.upload(a[i], status, run);
              localStorage.setItem(key, JSON.stringify(saved));
            }
            if (!saved.muted) {
              saved.muted = await this.upload(b[pairs[i]], status, run);
              localStorage.setItem(key, JSON.stringify(saved));
            }
            if (run !== this.generation || this.owner() !== this.user) return;
            if (!saved.job) {
              const j = await this.api("create", {
                title: a[i].name.replace(/\.mp4$/i, ""),
                original: saved.original,
                muted: saved.muted,
                prompt: this.node("dubPrompt").value,
              });
              saved.job = j.id;
              localStorage.setItem(key, JSON.stringify(saved));
            }
            await this.api("start", { id: saved.job });
            localStorage.removeItem(key);
            await this.jobs(run);
          }
          status.textContent = "全部上传完毕，云端任务已启动";
        });
      this.node("dubCreate").onclick = (e) =>
        this.action(e.currentTarget, async () => {
          const j = await this.api("create", {
            title: this.node("dubTitle").value,
            original: this.node("dubOriginalURL").value.trim(),
            muted: this.node("dubMutedURL").value.trim(),
            prompt: this.node("dubPrompt").value,
          });
          await this.jobs(run);
          await this.edit(j.id, run);
          await this.api("start", { id: j.id });
          await this.jobs(run);
        });
      await this.jobs(run);
      this.poll = setInterval(() => {
        if (run === this.generation) this.jobs(run).catch(() => {});
      }, 6000);
    },
    async jobs(run, cursor = "", append = false) {
      const data = await this.api("jobs", undefined, undefined, cursor);
      if (run !== this.generation) return;
      const root = this.node("dubJobs");
      if (!append) root.replaceChildren();
      const states = {
        created: "等待开始",
        queued: "云端排队",
        running: "处理中",
        needs_review: "待确认同步",
        ready: "可校对发布",
        failed: "失败，可重试",
      };
      for (const j of data.items) {
        const r = document.createElement("div");
        r.className = "dub-job";
        const text = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = j.title;
        const info = document.createElement("p");
        info.textContent = `${states[j.state] || j.state} · ${j.message || ""}`;
        text.append(title, info);
        const b = document.createElement("button");
        b.className = "btn secondary";
        b.textContent = "查看";
        b.onclick = () => this.action(b, () => this.edit(j.id, run));
        const p = document.createElement("progress");
        p.max = 100;
        p.value = j.progress || 0;
        r.append(text, p, b);
        root.append(r);
      }
      if (!root.children.length) root.textContent = "还没有制作任务";
      const more = this.node("dubJobsMore");
      more.replaceChildren();
      if (data.cursor) {
        const b = document.createElement("button");
        b.className = "btn secondary";
        b.textContent = "加载更多任务";
        b.onclick = () =>
          this.action(b, () => this.jobs(run, data.cursor, true));
        more.append(b);
      }
      if (
        this.job &&
        !this.dirty &&
        !this.node("dubEditor")?.classList.contains("dub-busy")
      ) {
        const j = data.items.find((x) => x.id === this.job.id);
        if (j && j.updated !== this.job.updated) await this.edit(j.id, run);
      }
    },
    async edit(id, run) {
      if (
        this.dirty &&
        this.job?.id !== id &&
        !confirm("当前字幕未保存，切换会丢弃修改。继续？")
      )
        return;
      const j = await this.api("job", undefined, id);
      if (run !== this.generation) return;
      this.job = j;
      this.cues = structuredClone(j.cues || []);
      this.dirty = false;
      const ready = j.state === "ready";
      this.node("dubEditor").innerHTML =
        `<section class="dub-panel"><h2>${this.e(j.title)} · 字幕校对</h2><p class="dub-status">${this.e([j.message, ...(j.check?.warnings || []), j.check?.note].filter(Boolean).join("\n"))}</p><div class="dub-actions"><button id="dubRetry" class="btn secondary">重试 / 继续（复用已完成分段）</button>${j.state === "needs_review" ? '<button id="dubAck" class="btn">已人工核对同步，继续识别</button>' : ""}</div><div class="dub-pair"><div class="dub-player"><video id="dubSource" controls preload="metadata" src="${this.e(j.original)}"></video><div class="dub-caption"><span id="dubSourceCaption"></span></div><p>原声视频</p></div><div class="dub-player"><video id="dubTarget" controls muted preload="metadata" src="${this.e(j.muted)}"></video><div class="dub-caption"><span id="dubTargetCaption"></span></div><p>消音视频</p></div></div><p class="dub-note">以原声播放器控制对照播放。抽样通过仍需检查口型和剪辑点。浏览器不支持的视频编码需先转为 H.264 / AAC。</p>${ready ? '<div class="dub-actions"><input id="dubFind" placeholder="原词"><input id="dubReplace" placeholder="正确词"><button id="dubReplaceAll" class="btn secondary">全文替换</button><input id="dubOffset" type="number" value="0" step="0.1" aria-label="字幕整体偏移秒数"><button id="dubShift" class="btn secondary">应用秒数偏移</button></div><div class="dub-actions"><button id="dubAdd" class="btn secondary">在播放位置新增一句</button><button id="dubSplit" class="btn secondary">在文字光标处切分句子</button></div><p class="dub-note">切分优先采用原声当前播放位置；若位置不在句内，则按文字比例估算，需试听校准。修改字幕不会改动原视频。</p><div class="dub-cues" id="dubCues"></div><div class="dub-actions"><button id="dubSave" class="btn">保存校对</button><span id="dubDirty"></span><button id="dubPublish" class="btn secondary">发布 / 更新配音材料</button></div><div class="dub-actions" id="dubExports"></div>' : ""}</section>`;
      const source = this.node("dubSource"),
        target = this.node("dubTarget");
      source.onplay = () => {
        target.currentTime = source.currentTime;
        target.play().catch(() => {});
      };
      source.onpause = () => target.pause();
      source.onseeking = () => (target.currentTime = source.currentTime);
      source.onratechange = () => (target.playbackRate = source.playbackRate);
      source.ontimeupdate = () => {
        if (
          !source.paused &&
          Math.abs(source.currentTime - target.currentTime) > 0.3
        )
          target.currentTime = source.currentTime;
        const c = this.cues.find(
          (c) => c.start <= source.currentTime && c.end > source.currentTime,
        );
        this.node("dubSourceCaption").textContent = c?.text || "";
      };
      target.ontimeupdate = () => {
        const c = this.cues.find(
          (c) => c.start <= target.currentTime && c.end > target.currentTime,
        );
        this.node("dubTargetCaption").textContent = c?.text || "";
      };
      this.node("dubRetry").onclick = (e) =>
        this.action(e.currentTarget, async () => {
          await this.api("start", { id });
          await this.jobs(run);
        });
      this.node("dubAck")?.addEventListener("click", (e) =>
        this.action(e.currentTarget, async () => {
          await this.api("start", { id, ack: true });
          await this.jobs(run);
        }),
      );
      if (!ready) return;
      this.node("dubRetry").hidden = true;
      this.renderCues();
      this.node("dubReplaceAll").onclick = () => {
        const a = this.node("dubFind").value;
        if (!a) return;
        this.cues.forEach(
          (c) => (c.text = c.text.split(a).join(this.node("dubReplace").value)),
        );
        this.markDirty();
        this.renderCues();
      };
      this.node("dubShift").onclick = () => {
        const n = Number(this.node("dubOffset").value);
        if (!Number.isFinite(n)) return;
        const cues = this.cues.map((c) => ({
          ...c,
          start: +(c.start + n).toFixed(3),
          end: +(c.end + n).toFixed(3),
        }));
        if (cues.some((c) => c.start < 0 || c.end > j.check.muted.duration))
          return this.notice("偏移后字幕超出视频范围，请先调整边界句");
        this.cues = cues;
        this.markDirty();
        this.renderCues();
      };
      this.node("dubAdd").onclick = () => {
        const t = source.currentTime;
        let i = this.cues.findIndex((c) => c.start > t);
        if (i < 0) i = this.cues.length;
        if (this.cues[i - 1]?.end > t)
          return this.notice("当前位置已有字幕，请切分或调整该句");
        const end = Math.min(
          t + 2,
          this.cues[i]?.start ?? Infinity,
          j.check.muted.duration,
        );
        if (end <= t) return;
        this.cues.splice(i, 0, {
          start: +t.toFixed(3),
          end: +end.toFixed(3),
          text: "New subtitle",
        });
        this.markDirty();
        this.renderCues();
      };
      this.node("dubSplit").onclick = () => {
        try {
          const i = this.focusIndex,
            c = this.cues[i];
          if (!c) throw Error("请先点击需要切分的字幕文字");
          const input =
              this.node("dubCues").children[i].querySelector("textarea"),
            result = DubbingCore.split(
              c,
              input.selectionStart,
              source.currentTime,
            );
          this.cues.splice(i, 1, ...result.cues);
          this.markDirty();
          this.renderCues();
          this.notice(
            result.estimated
              ? "已按文字比例估算时间，请试听校准"
              : "已按当前播放位置切分，请试听确认",
          );
        } catch (e) {
          this.notice(e.message);
        }
      };
      this.node("dubSave").onclick = (e) =>
        this.action(e.currentTarget, async () => {
          const panel = this.node("dubEditor");
          panel.classList.add("dub-busy");
          try {
            const updated = await this.api("save", {
              id,
              revision: this.job.revision,
              cues: structuredClone(this.cues),
            });
            if (run !== this.generation) return;
            this.job = updated;
            this.dirty = false;
            this.node("dubDirty").textContent = "已保存";
            this.notice("校对已保存。发布后学习者才会看到更新。");
          } finally {
            panel.classList.remove("dub-busy");
          }
        });
      this.node("dubPublish").onclick = (e) =>
        this.action(e.currentTarget, async () => {
          if (this.dirty) throw Error("请先保存校对内容");
          await this.api("publish", { id, revision: this.job.revision });
          this.notice("已发布。打开“配音材料”即可开始练习。");
        });
      for (const ext of ["srt", "vtt", "json"]) {
        const b = document.createElement("button");
        b.className = "btn secondary";
        b.textContent = "下载 " + ext.toUpperCase();
        b.onclick = () => {
          if (this.dirty) return this.notice("请先保存再导出");
          this.download(
            new Blob(
              [
                ext === "json"
                  ? JSON.stringify(
                      {
                        id: j.id,
                        title: j.title,
                        cues: this.cues,
                        check: j.check,
                        original: j.original,
                        muted: j.muted,
                      },
                      null,
                      2,
                    )
                  : DubbingCore.subtitles(this.cues, ext),
              ],
              {
                type:
                  ext === "json"
                    ? "application/json"
                    : "text/plain;charset=utf-8",
              },
            ),
            "subtitles." + ext,
          );
        };
        this.node("dubExports").append(b);
      }
      const pack = document.createElement("button");
      pack.className = "btn secondary";
      pack.textContent = "下载材料清单 JSON";
      pack.onclick = () => {
        if (this.dirty) return this.notice("请先保存再导出");
        this.download(
          new Blob(
            [
              JSON.stringify(
                {
                  schema: 1,
                  title: j.title,
                  videos: { original: j.original, muted: j.muted },
                  sources: j.sources,
                  subtitles: { language: "en", cues: this.cues },
                  check: j.check,
                },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
          "dubbing-material.json",
        );
      };
      const bundle = document.createElement("button");
      bundle.className = "btn secondary";
      bundle.textContent = "下载字幕资源 ZIP";
      bundle.onclick = () =>
        this.action(bundle, async () => {
          if (this.dirty) throw Error("请先保存再导出");
          const material = {
            schema: 1,
            title: j.title,
            videos: { original: j.original, muted: j.muted },
            sources: j.sources,
            check: j.check,
            cues: this.cues,
            note: "原视频保留在 Pone；此包包含字幕及视频直链，不重复打包视频。",
          };
          const files = {
            "subtitles.srt": DubbingCore.subtitles(this.cues),
            "subtitles.vtt": DubbingCore.subtitles(this.cues, "vtt"),
            "subtitles.json": JSON.stringify(
              { language: "en", cues: this.cues },
              null,
              2,
            ),
            "manifest.json": JSON.stringify(material, null, 2),
          };
          this.download(await DubbingCore.zip(files), "dubbing-resources.zip");
        });
      this.node("dubExports").append(bundle);
      this.node("dubExports").append(pack);
    },
    markDirty() {
      this.dirty = true;
      this.node("dubDirty").textContent = "有未保存修改";
    },
    renderCues() {
      const root = this.node("dubCues");
      root.replaceChildren();
      this.cues.forEach((c, i) => {
        const row = document.createElement("div");
        row.className = "dub-cue";
        const play = document.createElement("button");
        play.className = "btn secondary";
        play.textContent = "▶";
        play.title = `试听第 ${i + 1} 句`;
        play.onclick = () => {
          const v = this.node("dubSource");
          v.currentTime = c.start;
          v.play().catch(() => {});
        };
        const inputs = ["start", "end"].map((k) => {
          const x = document.createElement("input");
          x.type = "number";
          x.step = ".001";
          x.value = c[k];
          x.setAttribute(
            "aria-label",
            `第 ${i + 1} 句${k === "start" ? "开始" : "结束"}秒数`,
          );
          x.oninput = () => {
            c[k] = Number(x.value);
            this.markDirty();
          };
          return x;
        });
        const text = document.createElement("textarea");
        text.value = c.text;
        text.rows = 2;
        text.setAttribute("aria-label", `第 ${i + 1} 句字幕`);
        text.onfocus = () => (this.focusIndex = i);
        text.oninput = () => {
          c.text = text.value;
          this.markDirty();
        };
        const del = document.createElement("button");
        del.className = "btn secondary";
        del.textContent = "×";
        del.title = "删除本句";
        del.onclick = () => {
          this.cues.splice(i, 1);
          this.focusIndex = -1;
          this.markDirty();
          this.renderCues();
        };
        row.append(play, ...inputs, text, del);
        root.append(row);
      });
    },
    async db() {
      return new Promise((resolve, reject) => {
        const r = indexedDB.open("storyfox-dubbing-recordings", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("takes");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(Error("浏览器不能保存录音，请检查存储设置"));
      });
    },
    async take(key, value) {
      const db = await this.db();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(
            "takes",
            value === undefined ? "readonly" : "readwrite",
          ),
          store = tx.objectStore("takes"),
          r = value === undefined ? store.get(key) : store.put(value, key);
        let result;
        r.onsuccess = () => (result = r.result);
        tx.oncomplete = () => {
          db.close();
          resolve(result);
        };
        tx.onerror = () => {
          db.close();
          reject(Error("录音保存失败，浏览器空间可能不足"));
        };
      });
    },
    async practice(m, run) {
      this.material = m;
      this.takes = new Map();
      this.activeIndex = 0;
      this.practiceKey = `${this.user}:${m.id}:${m.revision}`;
      this.node("dubContent").innerHTML =
        `<section class="dub-panel"><h2>${this.e(m.title)}</h2><div class="dub-player"><video id="dubPracticeVideo" controls playsinline preload="metadata" src="${this.e(m.original)}"></video><div class="dub-caption"><span id="dubPracticeCaption"></span></div></div><div class="dub-actions"><button id="dubListen" class="btn secondary">听所选句原声</button><button id="dubRecord" class="btn">录制所选句</button><button id="dubStop" class="btn secondary" disabled>停止录制</button><button id="dubReview" class="btn secondary">回放本句配音</button><button id="dubReviewAll" class="btn secondary">整段配音预览</button><button id="dubDownloadAudio" class="btn secondary">导出整段配音 WAV</button></div><p class="dub-note">请戴耳机。录制时播放消音画面，麦克风只录你的声音；回放时叠加消音视频原有的背景音。录音保存在当前浏览器，按账号、材料和版本隔离，不会自动上传。WAV 导出包含你的配音和空白间隔，不包含视频或背景音。</p><p id="dubRecordStatus" role="status"></p><div id="dubSentences"></div></section>`;
      const root = this.node("dubSentences");
      for (let i = 0; i < m.cues.length; i++) {
        const c = m.cues[i],
          row = document.createElement("div");
        row.className = "dub-record-line" + (i === 0 ? " selected" : "");
        row.innerHTML = `<span class="dub-number">${i + 1}</span><p>${this.e(c.text)}<br><small>${DubbingCore.stamp(c.start, ".")} – ${DubbingCore.stamp(c.end, ".")}</small></p>`;
        const b = document.createElement("button");
        b.className = "btn secondary";
        b.textContent = "选择此句";
        b.onclick = () => {
          if (this.recording) return;
          this.stopPlayback();
          this.activeIndex = i;
          root
            .querySelectorAll(".dub-record-line")
            .forEach((r, j) => r.classList.toggle("selected", i === j));
        };
        row.append(b);
        root.append(row);
        try {
          const take = await this.take(`${this.practiceKey}:${i}`);
          if (run !== this.generation) return;
          if (take?.blob) {
            this.takes.set(i, take);
            b.textContent = "已录音 · 选择";
          }
        } catch (e) {
          this.notice(e.message);
        }
      }
      const video = this.node("dubPracticeVideo");
      video.ontimeupdate = () => {
        const c = m.cues.find(
          (c) => c.start <= video.currentTime && c.end > video.currentTime,
        );
        this.node("dubPracticeCaption").textContent = c?.text || "";
        if (this.clipEnd && video.currentTime >= this.clipEnd) {
          video.pause();
          this.clipEnd = null;
          if (this.recording) this.stopRecording();
        }
      };
      video.onseeking = () => {
        if (this.playbackAll && !this.settingVideo) {
          this.stopPlayback();
          this.notice("已跳转，请重新点击整段配音预览");
        }
      };
      video.onpause = () => {
        if (this.recording) this.stopRecording();
        if (this.playbackAll) this.stopPlayback();
      };
      video.onerror = () => {
        if (this.recording) this.stopRecording();
        this.notice(
          "视频无法播放，请检查 Pone 文件是否仍可访问，以及视频是否为浏览器支持的编码",
        );
      };
      video.onended = () => {
        if (this.recording) this.stopRecording();
        this.stopPlayback();
      };
      this.node("dubListen").onclick = (e) =>
        this.action(e.currentTarget, () => this.listen());
      this.node("dubRecord").onclick = (e) =>
        this.action(e.currentTarget, () => this.record(run));
      this.node("dubStop").onclick = () => this.stopRecording();
      this.node("dubReview").onclick = (e) =>
        this.action(e.currentTarget, () => this.review(false, run));
      this.node("dubReviewAll").onclick = (e) =>
        this.action(e.currentTarget, () => this.review(true, run));
      this.node("dubDownloadAudio").onclick = (e) =>
        this.action(e.currentTarget, () => this.exportAudio(run));
    },
    stopPlayback() {
      this.playbackAll = false;
      this.reviewAbort?.abort();
      this.reviewAbort = null;
      this.reviewSources?.forEach((s) => {
        try {
          s.stop();
        } catch {}
      });
      this.reviewSources = [];
      if (this.reviewContext) {
        this.reviewContext.close().catch(() => {});
        this.reviewContext = null;
      }
      this.audios.forEach((a) => a.pause());
      this.audios.clear();
      this.timers.forEach((t) => clearTimeout(t));
      this.timers.clear();
    },
    async setVideo(url, start, muted = false) {
      const v = this.node("dubPracticeVideo");
      this.settingVideo = true;
      try {
        v.pause();
        if (v.getAttribute("src") !== url) {
          v.src = url;
          await new Promise((resolve, reject) => {
            const timer = setTimeout(
              () => reject(Error("视频加载超时")),
              25000,
            );
            v.addEventListener(
              "loadedmetadata",
              () => {
                clearTimeout(timer);
                resolve();
              },
              { once: true },
            );
            v.addEventListener(
              "error",
              () => {
                clearTimeout(timer);
                reject(Error("视频加载失败"));
              },
              { once: true },
            );
          });
        }
        v.muted = muted;
        v.playbackRate = 1;
        if (Math.abs(v.currentTime - start) > 0.01) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(
              () => reject(Error("视频跳转超时")),
              15000,
            );
            v.addEventListener(
              "seeked",
              () => {
                clearTimeout(timer);
                resolve();
              },
              { once: true },
            );
            v.currentTime = start;
          });
        }
        return v;
      } finally {
        this.settingVideo = false;
      }
    },
    async listen() {
      if (this.recording) return;
      this.stopPlayback();
      const c = this.material.cues[this.activeIndex],
        v = await this.setVideo(this.material.original, c.start);
      this.clipEnd = c.end;
      await v.play();
      this.node("dubRecordStatus").textContent =
        `正在试听第 ${this.activeIndex + 1} 句`;
    },
    async record(run) {
      if (this.recording) return;
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error("此浏览器不支持录音，请使用 HTTPS 下的 Chrome / Edge");
      this.stopPlayback();
      const index = this.activeIndex,
        c = this.material.cues[index],
        key = `${this.practiceKey}:${index}`,
        owner = this.user;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (run !== this.generation || this.owner() !== owner) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.streams.add(stream);
      try {
        const v = await this.setVideo(this.material.muted, c.start, true);
        if (run !== this.generation) {
          stream.getTracks().forEach((t) => t.stop());
          this.streams.delete(stream);
          return;
        }
        const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(
          (t) => MediaRecorder.isTypeSupported(t),
        );
        const recorder = new MediaRecorder(
            stream,
            type ? { mimeType: type } : undefined,
          ),
          chunks = [];
        this.recorder = recorder;
        this.recording = true;
        this.node("dubStop").disabled = false;
        this.node("dubRecord").disabled = true;
        this.node("dubRecordStatus").textContent =
          `正在录制第 ${index + 1} 句…`;
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          this.streams.delete(stream);
          if (run !== this.generation || this.owner() !== owner) return;
          this.recording = false;
          this.node("dubRecord").disabled = false;
          this.node("dubStop").disabled = true;
          v.pause();
          const blob = new Blob(chunks, { type: recorder.mimeType });
          if (blob.size) {
            const take = {
              blob,
              recorded_at: Date.now(),
              start: c.start,
              end: c.end,
            };
            this.takes.set(index, take);
            try {
              await this.take(key, take);
              if (run === this.generation) {
                this.node("dubRecordStatus").textContent =
                  `第 ${index + 1} 句已保存，可回放或重新录制`;
                this.node("dubSentences").children[index].querySelector(
                  "button",
                ).textContent = "已录音 · 选择";
              }
            } catch (e) {
              this.notice(e.message);
            }
          }
        };
        recorder.onerror = () => {
          this.stopRecording();
          this.notice("录音失败，请检查麦克风权限后重试");
        };
        this.clipEnd = c.end;
        await v.play();
        if (run !== this.generation) return;
        recorder.start();
        const timer = setTimeout(
          () => {
            if (run === this.generation) this.stopRecording();
          },
          Math.ceil((c.end - c.start) * 1000) + 500,
        );
        this.timers.add(timer);
      } catch (e) {
        this.recording = false;
        stream.getTracks().forEach((t) => t.stop());
        this.streams.delete(stream);
        if (run === this.generation) {
          this.node("dubRecord").disabled = false;
          this.node("dubStop").disabled = true;
        }
        throw e;
      }
    },
    stopRecording() {
      this.recording = false;
      if (this.recorder?.state === "recording") this.recorder.stop();
    },
    async review(all, run) {
      if (this.recording) return;
      this.stopPlayback();
      const start = all ? 0 : this.material.cues[this.activeIndex].start;
      const selected = all
        ? [...this.takes.entries()]
        : [[this.activeIndex, this.takes.get(this.activeIndex)]];
      if (!selected.some(([, t]) => t)) throw Error("请先录制配音");
      const ctx = new AudioContext();
      this.reviewContext = ctx;
      await ctx.resume();
      const prepared = [];
      try {
        for (const [i, t] of selected) {
          if (t)
            prepared.push({
              i,
              buffer: await ctx.decodeAudioData(await t.blob.arrayBuffer()),
            });
        }
        if (run !== this.generation) {
          await ctx.close();
          return;
        }
        const v = await this.setVideo(this.material.muted, start);
        this.clipEnd = all ? null : this.material.cues[this.activeIndex].end;
        this.playbackAll = true;
        const controller = new AbortController();
        this.reviewAbort = controller;
        const stop = () => {
          this.reviewSources?.forEach((s) => {
            try {
              s.stop();
            } catch {}
          });
          this.reviewSources = [];
        };
        const sync = () => {
          stop();
          if (v.paused || v.seeking) return;
          for (const { i, buffer } of prepared) {
            const c = this.material.cues[i],
              offset = Math.max(0, v.currentTime - c.start),
              delay = Math.max(0, c.start - v.currentTime),
              duration = Math.min(
                buffer.duration - offset,
                c.end - Math.max(v.currentTime, c.start),
              );
            if (duration <= 0) continue;
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = v.playbackRate;
            source.connect(ctx.destination);
            source.start(
              ctx.currentTime + delay / v.playbackRate,
              offset,
              duration,
            );
            this.reviewSources.push(source);
          }
        };
        for (const event of ["playing", "seeked", "ratechange"])
          v.addEventListener(event, sync, { signal: controller.signal });
        for (const event of ["waiting", "seeking"])
          v.addEventListener(event, stop, { signal: controller.signal });
        await v.play();
        sync();
        this.node("dubRecordStatus").textContent = all
          ? "正在预览整段配音（未录制的句子保留空白）；暂停或跳转后请重新点击预览"
          : "正在回放本句配音";
      } catch (e) {
        this.stopPlayback();
        throw e;
      }
    },
    async exportAudio(run) {
      if (this.recording) throw Error("请先停止录制");
      if (!this.takes.size) throw Error("请先录制至少一句");
      this.notice("正在合成配音 WAV，请稍候…");
      const rate = 16000,
        duration = this.material.duration;
      if (duration > 1800) throw Error("材料超过 30 分钟");
      const offline = new OfflineAudioContext(
          1,
          Math.ceil(duration * rate),
          rate,
        ),
        decoder = new AudioContext();
      try {
        for (const [i, t] of this.takes) {
          const buffer = await decoder.decodeAudioData(
            await t.blob.arrayBuffer(),
          );
          if (run !== this.generation) return;
          const cue = this.material.cues[i],
            source = offline.createBufferSource();
          source.buffer = buffer;
          source.connect(offline.destination);
          source.start(
            cue.start,
            0,
            Math.min(buffer.duration, cue.end - cue.start),
          );
        }
        const result = await offline.startRendering();
        if (run !== this.generation) return;
        this.download(
          DubbingCore.pcmWav([result.getChannelData(0)], rate),
          "my-dubbing.wav",
        );
        this.notice("配音 WAV 已导出，可与消音视频按同一时间轴合成。");
      } finally {
        await decoder.close();
      }
    },
  };
  window.DubbingStudio = D;
  window.addEventListener("beforeunload", (e) => {
    if (D.dirty || D.recording) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
})();
