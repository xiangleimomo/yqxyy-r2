(() => {
  "use strict";
  const MARK = "YQX_BILI_BRIDGE_V1";
  const allowedOrigins = new Set([
    "https://yqxxyy.netlify.app",
    "http://localhost:8888",
    "http://127.0.0.1:8888"
  ]);
  if (!allowedOrigins.has(location.origin)) return;

  window.addEventListener("message", event => {
    if (event.source !== window || event.origin !== location.origin ||
        !event.data || event.data.__yqx !== MARK) return;
    if (event.data.frame && event.data.frame !== "bilibili") return;
    const command = event.data.command;
    if (!["play", "pause", "seek", "getTime", "setRate"].includes(command)) return;

    const frame = document.querySelector(
      "iframe#biliFrame[src^='https://player.bilibili.com/'], iframe[src^='https://player.bilibili.com/']"
    );
    if (!frame?.contentWindow) {
      window.postMessage({
        __yqx: MARK, channel: "bili-frame", event: "unavailable",
        value: "B站播放器 iframe 尚未加载", requestId: event.data.requestId
      }, location.origin);
      return;
    }
    frame.contentWindow.postMessage({
      __yqx: MARK, command, value: event.data.value, requestId: event.data.requestId
    }, "https://player.bilibili.com");
  });

  window.addEventListener("message", event => {
    if (event.source === window || event.origin !== "https://player.bilibili.com" ||
        !event.data || event.data.__yqx !== MARK || event.data.channel !== "bili-frame") return;
    window.postMessage({
      __yqx: MARK, channel: "bili-frame", event: event.data.event,
      value: event.data.value, requestId: event.data.requestId
    }, location.origin);
  });
})();