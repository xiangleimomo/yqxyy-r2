// Shared letter-voyage controls. The host owns inputs, account and results.
ArcadeKit.letterConsole=function(e,action,activate){
  'use strict';
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const density=lite()?1:2;
  canvas.width=900*density;canvas.height=600*density;
  const reader=find('.word-reader-focus'), pause=find('#arcade-pause');
  const sound=document.createElement('button');
  sound.type='button';pause.after(sound);
  function soundLabel(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  soundLabel();on(sound,'click',()=>{audio.toggle();soundLabel()});
  function pronounce(w){
    if(!w)return;
    audio.pronounce(w.en,()=>{term.textContent=e.target.en+' · '+e.target.zh+'（暂无本机发音）'});
  }
  const glossary=find('.word-reader-list');
  glossary.replaceChildren();
  for(const w of e.pool){
    const chip=document.createElement('button'), term=document.createElement('strong'), meaning=document.createElement('span');
    chip.type='button';chip.className='word-reader-chip';
    term.textContent=w.en;meaning.textContent=w.zh;chip.append(term,meaning);glossary.append(chip);
    on(chip,'click',()=>pronounce(w));
  }
  const preview=document.createElement('span'),status=document.createElement('span');
  preview.className='flux-preview';status.className='flux-event';
  status.setAttribute('role','status');
  find('#mission').append(preview,status);
  const term=document.createElement('button');
  term.type='button';term.className='flux-term';reader.replaceChildren(term);
  on(term,'click',()=>pronounce(e.target));
  const pull=document.createElement('button');
  pull.type='button';pull.textContent=action;pull.className='flux-pull';pause.before(pull);
  let hold=null,drag=null;
  function prompt(index){
    const word=e.target.en;
    preview.textContent='下一个 '+word[index];
    status.replaceChildren();
    status.setAttribute('aria-label','已拼 '+(word.slice(0,index)||'0')+'，共 '+word.length+' 个字母');
    for(const [i,ch] of [...word].entries()){
      const slot=document.createElement(i<index?'strong':'span');
      if(i<index)slot.textContent=ch;
      if(i===index)slot.className='current';
      status.append(slot);
    }
    term.textContent=word+' · '+e.target.zh;
    term.setAttribute('aria-label','听发音 '+term.textContent);
  }
  const active=()=>e.running&&!e.paused&&!round.done;
  function pulling(){return active()&&(e.keys.has(' ')||hold!==null)}
  function resetInput(){
    drag=null;hold=null;e.pointer.down=false;e.keys.delete(' ');pull.classList.remove('engaged');
  }
  on(window,'blur',resetInput);on(pause,'click',resetInput);
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')resetInput()});
  if(activate)on(pull,'click',()=>{if(active())activate()});
  else on(pull,'pointerdown',ev=>{
    if(!active()||ev.button!==0||hold!==null)return;
    ev.preventDefault();pull.setPointerCapture(ev.pointerId);hold=ev.pointerId;
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    on(pull,type,ev=>{if(ev.pointerId===hold)hold=null});
    on(canvas,type,ev=>{if(ev.pointerId===drag?.id)drag=null});
  }
  // Some WebViews report an interrupted gesture only as touchcancel.
  // Scope the fallback to this round and the original touch surface.
  stage.addEventListener('touchcancel',ev=>{
    if(ev.targetTouches.length)return;
    if(ev.target===pull&&typeof hold==='number')hold=null;
    if(ev.target===canvas){drag=null;e.pointer.down=false}
    pull.classList.toggle('engaged',pulling());
  },{capture:true,passive:true,signal:round.abort.signal});
  on(pull,'keydown',ev=>{
    if(activate){if(ev.repeat&&['Enter',' '].includes(ev.key))ev.preventDefault();return}
    if(active()&&['Enter',' '].includes(ev.key)){ev.preventDefault();if(!ev.repeat)hold='key'}
  });
  on(pull,'keyup',()=>{if(hold==='key')hold=null});
  on(pull,'blur',()=>{if(hold==='key')hold=null});
  e.tap=(p,ev)=>{
    if(!ev.isPrimary||ev.button!==0||drag)return;
    drag={id:ev.pointerId,x:p.x,y:p.y,fresh:true};
  };
  on(canvas,'pointermove',ev=>{
    if(!active()||drag?.id!==ev.pointerId)return;
    drag.x=e.pointer.x;drag.y=e.pointer.y;drag.fresh=true;
  });
  function held(){
    const down=pulling();pull.classList.toggle('engaged',down);return down;
  }
  return {canvas,ctx,audio,lite,density,prompt,term,glossary,pull,active,held,resetInput,get drag(){return drag}};
};
