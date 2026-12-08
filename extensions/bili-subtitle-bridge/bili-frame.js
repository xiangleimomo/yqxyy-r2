(() => {
  "use strict";
  const MARK = "YQX_BILI_BRIDGE_V1";
  const allowedParents = new Set([
    "https://yqxxyy.netlify.app",
    "http://localhost:8888",
    "http://127.0.0.1:8888"
  ]);
  let parentOrigin = "";
  const send = (event, value, requestId) => {
    if (!parentOrigin) return;
    window.parent.postMessage({ __yqx: MARK, channel: "bili-frame", event, value, requestId }, parentOrigin);
  };
  const getVideo = () => document.querySelector("video");

  function execute(v, d) {
    try {
      if (d.command === "play") {
        v.play().then(() => send("playing", v.currentTime, d.requestId))
          .catch(e => send("error", String(e), d.requestId));
      } else if (d.command === "pause") {
        v.pause();
        send("paused", v.currentTime, d.requestId);
      } else if (d.command === "seek") {
        v.currentTime = Math.max(0, Number(d.value) || 0);
        v.play().then(() => send("seeked", v.currentTime, d.requestId))
          .catch(() => send("seeked", v.currentTime, d.requestId));
      } else if (d.command === "getTime") {
        send("time", v.currentTime, d.requestId);
      } else if (d.command === "setRate") {
        v.playbackRate = Math.max(.5, Math.min(2, Number(d.value) || 1));
        send("rate", v.playbackRate, d.requestId);
      }
    } catch (error) {
      send("error", String(error), d.requestId);
    }
  }

  window.addEventListener("message", event => {
    if (event.source !== window.parent || !allowedParents.has(event.origin) ||
        !event.data || event.data.__yqx !== MARK ||
        !["play", "pause", "seek", "getTime", "setRate"].includes(event.data.command)) return;
    parentOrigin = event.origin;
    const v = getVideo();
    if (!v) {
      send("unavailable", "B站视频元素尚未就绪", event.data.requestId);
      return;
    }
    if (event.data.command === "seek" && v.readyState < 1) {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        send("error", "等待 B站视频时间轴就绪超时", event.data.requestId);
      }, 10000);
      v.addEventListener("loadedmetadata", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        execute(v, event.data);
      }, { once: true });
      return;
    }
    execute(v, event.data);
  });

  const attach = () => {
    const v = getVideo();
    if (!v || v.dataset.yqxBridge) return;
    v.dataset.yqxBridge = "1";
    ["timeupdate", "seeked", "play", "pause", "ended", "ratechange"].forEach(type => {
      v.addEventListener(type, () => send(type, type === "ratechange" ? v.playbackRate : v.currentTime));
    });
    if (parentOrigin) send("time", v.currentTime);
  };
  new MutationObserver(attach).observe(document.documentElement, { childList: true, subtree: true });
  attach();
})();