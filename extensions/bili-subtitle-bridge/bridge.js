(() => {
  "use strict";
  const MARK="YQX_BILI_BRIDGE_V1";
  const allowed=new Set(["https://yqxxyy.netlify.app","http://localhost:8888","http://127.0.0.1:8888"]);
  window.addEventListener("message",event=>{
    if(event.source!==window||event.origin!==location.origin||!event.data||event.data.__yqx!==MARK)return;
    const frame=event.data.frame;
    if(frame && frame!== "bilibili")return;
    const command=event.data.command;
    if(!["play","pause","seek","getTime","setRate"].includes(command))return;
    const target=document.querySelector("#biliPlayer iframe, iframe[src*='player.bilibili.com'], iframe[src*='bilibili.com/player']");
    if(!target?.contentWindow)return;
    const payload={__yqx:MARK,command,value:event.data.value,requestId:event.data.requestId};
    target.contentWindow.postMessage(payload,"https://player.bilibili.com");
  });
  window.addEventListener("message",event=>{
    if(event.source===window||event.origin!=="https://player.bilibili.com"||!event.data||event.data.__yqx!==MARK||event.data.channel!=="bili-frame")return;
    window.postMessage({__yqx:MARK,channel:"bili-frame",event:event.data.event,value:event.data.value,requestId:event.data.requestId},"*");
  });
})();