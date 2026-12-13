/* Website-level sandboxing for third-party players. Does not intercept
 * foreign-origin requests, modify providers or bypass access controls. */
(function(root,factory){
  const guard=factory();
  if(typeof module==='object'&&module.exports)module.exports=guard;
  else root.SFWebEmbedGuard=guard;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const adHosts=new Set([
    'doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com',
    'adnxs.com','popads.net','popcash.net','propellerads.com','onclickads.net','exoclick.com',
    'exosrv.com','adsterra.com','hilltopads.net','realsrv.com','trafficjunky.net','adscore.com',
    'clickadu.com','popmyads.com','a-ads.com','ad-maven.com','adform.net','adsrvr.org',
    'rubiconproject.com','pubmatic.com','openx.net','criteo.com','taboola.com','outbrain.com',
    'smartadserver.com','mgid.com','trafficstars.com','adcash.com','onclkds.com','onclickalgo.com'
  ]);
  function validUrl(raw){
    try{
      const url=new URL(raw),host=url.hostname.toLowerCase().replace(/\.+$/,'');
      if(url.protocol!=='https:'||url.username||url.password||!host||url.port)return null;
      if([...adHosts].some(d=>host===d||host.endsWith('.'+d)))return null;
      return url;
    }catch{return null;}
  }
  function desktop(){
    return !/Android|iPhone|iPad|iPod|Mobile|YQXYYAndroid|YQXYYTV/i.test(navigator.userAgent||'')&&
      navigator.userAgentData?.mobile!==true&&!(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  }
  function secure(frame,raw,siteOrigin,{strict=false}={}){
    const url=validUrl(raw);
    if(!url)return null;
    // No allow-popups, allow-popups-to-escape-sandbox, allow-top-navigation,
    // allow-forms, allow-downloads, or allow-modals. Always set before src.
    const external=url.origin!==siteOrigin;
    frame.setAttribute('sandbox',external&&!strict?'allow-scripts allow-same-origin':'allow-scripts');
    frame.setAttribute('referrerpolicy','no-referrer');
    frame.setAttribute('allow',"autoplay; fullscreen; encrypted-media; picture-in-picture; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'; serial 'none'; clipboard-read 'none'; clipboard-write 'none'; display-capture 'none'");
    frame.allowFullscreen=true;
    return url;
  }
  // Strict isolation is opt-in because opaque origins can break otherwise
  // legitimate playback (CORS, storage, DRM). Both modes block new windows.
  function strictMode(){
    try{return sessionStorage.getItem('sf-web-embed-strict')==='1';}catch{return false;}
  }
  function addControls(host,frame,reload,onClose){
    const bar=document.createElement('div');bar.className='sf-embed-guard-bar';
    const text=document.createElement('span');text.textContent='弹窗及外部跳转防护已开启';
    const strict=document.createElement('button');strict.type='button';strict.className='btn secondary';
    strict.textContent=strictMode()?'加强隔离：开':'加强隔离：关';
    strict.title='加强跨域隔离，可能影响部分播放器；两种模式均拦截弹窗和外部跳转';
    strict.onclick=()=>{try{sessionStorage.setItem('sf-web-embed-strict',strictMode()?'0':'1');}catch{return;}reload();};
    const close=document.createElement('button');close.type='button';close.className='btn secondary';close.textContent='关闭第三方播放器';
    close.onclick=()=>{if(typeof onClose==='function')onClose();frame.remove();text.textContent='已关闭第三方播放器；请选择其他播放源或重新加载。';close.disabled=true;};
    bar.append(text,strict,close);host.insertAdjacentElement('afterend',bar);
    return bar;
  }
  return {validUrl,desktop,secure,strictMode,addControls};
});
