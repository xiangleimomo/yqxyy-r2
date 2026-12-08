(() => {
  "use strict";
  const MARK="YQX_BILI_BRIDGE_V1";
  const allowedParents=new Set(["https://yqxxyy.netlify.app","http://localhost:8888","http://127.0.0.1:8888"]);
  const send=(event,value,requestId)=>window.parent.postMessage({__yqx:MARK,channel:"bili-frame",event,value,requestId},"*");
  function video(){return document.querySelector("video")}
  function run(d){
    const v=video();if(!v)return send("unavailable",null,d.requestId);
    try{
      if(d.command==="play")v.play().then(()=>send("playing",v.currentTime,d.requestId)).catch(e=>send("error",String(e),d.requestId));
      else if(d.command==="pause"){v.pause();send("paused",v.currentTime,d.requestId)}
      else if(d.command==="seek"){v.currentTime=Math.max(0,Number(d.value)||0);v.play().catch(()=>{});send("seeked",v.currentTime,d.requestId)}
      else if(d.command==="getTime")send("time",v.currentTime,d.requestId);
      else if(d.command==="setRate"){v.playbackRate=Math.max(.5,Math.min(2,Number(d.value)||1));send("rate",v.playbackRate,d.requestId)}
    }catch(e){send("error",String(e),d.requestId)}
  }
  window.addEventListener("message",e=>{if(e.source!==window.parent||!["https://yqxxyy.netlify.app","http://localhost:8888","http://127.0.0.1:8888"].includes(e.origin)||!e.data||e.data.__yqx!==MARK)return;run(e.data)});
  const attach=()=>{const v=video();if(!v||v.dataset.yqxBridge)return;v.dataset.yqxBridge="1";["timeupdate","seeked","play","pause","ratechange"].forEach(type=>v.addEventListener(type,()=>send(type,v.currentTime)))};
  new MutationObserver(attach).observe(document.documentElement,{childList:true,subtree:true});attach();
})();