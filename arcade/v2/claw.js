// G08: one lesson-owned bank, one campaign charge. The plush is a carrier for
// the word tag, never an illustration or translation of the word.
Arcade.register('G08', () => {
  'use strict';
  const e=Arcade.start('G08','按住移动，松手抓取。先抓上层，移出柜子可取消。五次机会，送出三个目标词过关。',[{key:' ',label:'抓取'}]);
  const {ctx,canvas}=e, stage=canvas.closest('.stage');
  const find=q=>stage.querySelector(q);
  const readout=find('.word-reader-focus'), grabButton=find('[data-key=" "]'), pause=find('#arcade-pause');
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const scale=lite()?1:2;
  canvas.width=900*scale;canvas.height=600*scale;
  canvas.setAttribute('aria-label','抓娃娃。左右键移动，空格抓取，P 暂停。按住预览单词，移出柜子松手取消。');
  let x=450,y=110,phase='move',cargo=null,tries=5,won=0,drag=null,dirty=true;
  let receipt=null, preview=null;
  let items=Array.from({length:14},(_,i)=>({
    x:80+i%7*120,y:425+Math.floor(i/7)*85,word:e.pool[i%e.pool.length],r:35,
    toy:(i%7+Math.floor(i/7)*3)%6
  }));
  // Use the available portrait height for shelf clearance rather than stretching the toys.
  let extra=0;
  const extended=matchMedia('(orientation:portrait) and (min-height:650px)');
  function restoreHeight(){
    if(extended.matches&&document.body.classList.contains('mobile-canvas'))return;
    extra=0;canvas.height=600*scale;dirty=true;
  }
  on(window,'resize',restoreHeight);
  const resize=new ResizeObserver(()=>{
    if(!canvas.clientWidth)return;
    const targetHeight=extended.matches&&document.body.classList.contains('mobile-canvas')
      ? Math.round(900*canvas.clientHeight/canvas.clientWidth) : 600;
    extra=Math.max(0,targetHeight-600);
    if(canvas.height!==(600+extra)*scale)canvas.height=(600+extra)*scale;
    dirty=true;
  });
  resize.observe(canvas);
  round.abort.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  const sheet=new Image();
  sheet.onload=()=>{dirty=true};
  sheet.src='assets/v2/claw-plush.webp';
  const sound=document.createElement('button');
  sound.type='button';pause.after(sound);
  function labelSound(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  labelSound();
  on(sound,'click',()=>{audio.toggle();labelSound()});
  function pronounce(word){
    const line=word.en+' · '+word.zh;
    readout.textContent=line;
    audio.pronounce(word.en,()=>{if(readout.textContent===line)readout.textContent+=' · 暂无本机语音'});
  }
  [...stage.querySelectorAll('.word-reader-chip')].forEach((chip,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className=chip.className;
    button.append(...chip.childNodes);chip.replaceWith(button);
    on(button,'click',()=>pronounce(e.pool[i]));
  });
  const targetButton=document.createElement('button');
  targetButton.type='button';targetButton.className='claw-task';
  find('#mission').append(targetButton);
  on(targetButton,'click',()=>pronounce(e.target));
  const hud=()=>{
    e.hud('机会 '+tries+'/5 · 抓中 '+won+'/3');
    grabButton.disabled=phase!=='move'||!tries;
    dirty=true;
  };
  function target(){
    // Identical occlusion test and order: only the first toy in a column is reachable.
    const available=items.filter(i=>!items.some(j=>j!==i&&Math.abs(j.x-i.x)<28&&j.y<i.y));
    e.target=Arcade.pick(available).word;
    preview=available.find(i=>Math.abs(i.x-x)<28);
    targetButton.textContent='请抓  '+e.target.en+' · '+e.target.zh;
    targetButton.setAttribute('aria-label',targetButton.textContent+'，点此听发音');
    hud();
  }
  target();
  readout.textContent='点目标词听发音 · 按住预览';
  function aim(value){
    x=Arcade.clamp(value,55,845);dirty=true;
    const item=items.find(i=>Math.abs(i.x-x)<28);
    if(item!==preview||!readout.textContent.startsWith('对准')){
      preview=item;
      readout.textContent=item?'对准  '+item.word.en+' · '+item.word.zh:'未对准';
    }
  }
  function cancel(){drag=null;preview=null;dirty=true}
  function grab(){
    if(phase!=='move'||!tries)return;
    cancel();tries--;phase='down';receipt=null;
    readout.textContent='抓爪下降中';
    audio.notes([494,392],.1);hud();
  }
  on(window,'blur',cancel);on(canvas,'pointercancel',cancel);on(pause,'click',cancel);
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')cancel()});
  on(document,'visibilitychange',()=>{if(document.hidden&&e.running&&!e.paused&&!round.done)pause.click()});
  on(find('#arcade-start'),'click',()=>{e.pressed.clear();dirty=true});
  on(grabButton,'click',event=>{
    if(event.detail===0&&e.running&&!e.paused)grab();
  });
  e.tap=(p,event)=>{
    if(drag||phase!=='move'||(event&&event.button!==0))return;
    drag={id:event?.pointerId};aim(p.x);
  };
  e.move=p=>{
    if(phase==='move'&&drag&&e.pointer.down)aim(p.x);
  };
  e.release=(p,event)=>{
    if(!drag||drag.id!==event?.pointerId)return;
    cancel();
    if(p.x<0||p.x>900||p.y<0||p.y>600){readout.textContent='已取消 · 不扣机会';return}
    aim(p.x);grab();
  };
  function finishTurn(){
    if(won>=3||!tries){
      e.end(won>=3,won>=3?'抓取挑战成功！':'机会用完了');
      app.querySelector('#campaign-next,.result-banner button')?.focus({preventScroll:true});
      return;
    }
    phase='move';target();
  }
  e.update=dt=>{
    if(phase==='move'){
      const direction=Number(e.keys.has('ArrowRight'))-Number(e.keys.has('ArrowLeft'));
      if(direction&&!drag)aim(x+direction*250*dt);
      if(e.pressed.has(' '))grab();
      return;
    }
    dirty=true;
    if(phase==='down'){
      y+=220*dt;
      const hit=items.find(i=>Math.abs(i.x-x)<28&&Math.abs(i.y-y)<25);
      if(hit){
        cargo=hit;items=items.filter(i=>i!==hit);phase='up';
        readout.textContent=hit.word.en+' · '+hit.word.zh;
        audio.notes([523,659]);
      }else if(y>545){
        phase='up';readout.textContent='抓空了 · 对准标签中央再试';
        audio.notes([294,220]);
      }
    }else if(phase==='up'){
      y-=130*dt;
      if(y<=110){y=110;phase=cargo?'deliver':'return'}
    }else if(phase==='deliver'){
      x-=220*dt;
      if(x<=65){x=65;phase='drop'}
    }else if(phase==='drop'){
      y+=250*dt;
      if(y>480){
        const correct=cargo.word.en===e.target.en, points=correct?200:30;
        if(correct)won++;
        e.score+=points;
        receipt={at:e.elapsed,points};
        readout.textContent=(correct?'抓中目标 ':'非目标 ')+cargo.word.en+'  +'+points;
        audio.notes(correct?[523,659,784,1047]:[392,330]);
        cargo=null;phase='return';hud();
      }
    }else{
      y-=300*dt;
      if(y<=110){y=110;finishTurn()}
    }
  };
  e.state={get phase(){return phase},get items(){return items},get x(){return x},get y(){return y},
    get tries(){return tries},get won(){return won},get cargo(){return cargo}};

  // The rack is drawn in perspective. Keep gameplay coordinates and hit boxes untouched.
  const shelf=i=>i.y===425?310+extra*.57:453+extra*.92;
  function box(x,y,w,h,r,fill){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  }
  function metal(y,h){
    const g=ctx.createLinearGradient(0,y,0,y+h);
    ['#875631','#ffe7b1','#ffc167','#ad5b26','#48261a'].forEach((v,i)=>g.addColorStop(i/4,v));
    return g;
  }
  function tag(item,cx,cy,hot){
    const text=item.word.en;
    const taller=extra>100;
    box(cx-56,cy-(taller?21:17),112,taller?47:37,10,hot?'#ffdc83':'#072430');
    ctx.lineWidth=2;ctx.strokeStyle=hot?'#fff6dd':'#cda368';ctx.stroke();
    ctx.fillStyle=hot?'#321911':'#fff5cd';ctx.textAlign='center';
    if(text.length>8){
      const mid=Math.ceil(text.length/2);
      ctx.font=taller?'700 20px system-ui':'700 16px system-ui';ctx.fillText(text.slice(0,mid),cx,cy-2,104);
      ctx.fillText(text.slice(mid),cx,cy+(taller?18:14),104);
    }else{
      ctx.font=taller?'700 26px system-ui':'700 22px system-ui';ctx.fillText(text,cx,cy+9,104);
    }
    e.labels.push({word:item.word,text,x:cx,y:cy*600/(600+extra)+5});
  }
  function plush(item,cx,cy,hot=false){
    if(sheet.naturalWidth){
      ctx.drawImage(sheet,item.toy%3*256,Math.floor(item.toy/3)*256,256,256,cx-56,cy-56,112,112);
    }
    tag(item,cx,cy+56,hot);
  }
  function rack(){
    for(const line of [355+extra*.57,498+extra*.92]){
      box(24,line,830,10,5,metal(line,10));
      box(30,line+11,820,4,2,'#00232cc2');
    }
    for(const item of items){
      const h=shelf(item);
      ctx.save();ctx.fillStyle='#010e16a6';
      ctx.beginPath();ctx.ellipse(item.x,h+43,44,7,0,0,Math.PI*2);ctx.fill();ctx.restore();
      plush(item,item.x,h,phase==='move'&&item===preview);
    }
  }
  // Separate the delivery chute from the fixed rack. It only opens in front of
  // the first column while the trolley delivers a prize, then retracts.
  function chute(){
    if(phase!=='drop' && !(phase==='return'&&receipt))return;
    const open=lite()?1:Arcade.clamp((y-110)/135,0,1);
    ctx.save();ctx.translate(0,extra*.92+(1-open)*160);
    box(5,462,126,97,18,metal(462,100));
    box(12,470,112,78,14,'#10262a');
    box(17,476,102,38,10,'#020f15');
    e.text('出 口',68,539,19,'#ffe2a5');
    ctx.restore();
  }
  function claw(cx,cy){
    ctx.save();
    box(cx-5,39,10,cy-39,5,'#081920');
    box(cx-3,39,4,cy-39,2,'#9fd3ce');
    box(cx-38,21,76,39,12,metal(21,39));
    box(cx-30,28,60,24,9,'#0e3140');
    box(cx-18,35,36,8,4,'#81ffff');
    ctx.translate(cx,cy);
    const grip=cargo?1:0;
    for(const sign of [-1,1]){
      ctx.save();ctx.scale(sign,1);
      ctx.beginPath();ctx.moveTo(10,0);
      ctx.bezierCurveTo(29,1,49,14,48,34);
      ctx.quadraticCurveTo(48,44,grip?27:46,grip?59:62);
      ctx.lineCap='round';ctx.strokeStyle='#291b16';ctx.lineWidth=16;ctx.stroke();
      ctx.strokeStyle=metal(-5,77);ctx.lineWidth=12;ctx.stroke();
      ctx.strokeStyle='#fff9c2a6';ctx.lineWidth=3;ctx.stroke();
      ctx.restore();
    }
    box(-26,-16,52,34,14,metal(-16,34));
    box(-17,-8,34,17,8,'#113843');
    box(-10,-4,20,8,4,cargo?'#ffce70':'#84fff0');
    ctx.restore();
  }
  e.shouldDraw=()=>dirty;
  e.draw=()=>{
    dirty=false;e.labels.length=0;
    ctx.save();ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,900,600+extra);
    rack();
    const delivery=phase==='drop'||(phase==='return'&&receipt);
    const cy=delivery ? y+(y-110)*extra*.92/370
      : y<=400 ? 110+(y-110)*(.54+extra*.57/290)
      : 266.6+extra*.57+(y-400)*(1.68+extra*.35/85);
    if(phase==='move'){
      const stop=preview?shelf(preview)-53:535+extra*.92;
      ctx.save();ctx.strokeStyle='#82ffedab';ctx.lineWidth=3;ctx.setLineDash([5,9]);
      ctx.beginPath();ctx.moveTo(x,cy);ctx.lineTo(x,stop);ctx.stroke();ctx.restore();
    }
    if(phase==='move'&&preview){
      // A direct magnifier for long tags, including narrow phones without a chip list.
      const text=preview.word.en;
      const width=Math.max(155,Math.min(500,text.length*28+40));
      const center=Arcade.clamp(x,width/2+49,851-width/2);
      const ty=215+extra*.28;
      box(center-width/2,ty-27,width,54,22,'#021a26ed');
      ctx.lineWidth=2;ctx.strokeStyle='#9af7e0';ctx.stroke();
      ctx.fillStyle='#fff4ca';ctx.textAlign='center';ctx.font='700 39px system-ui';
      ctx.fillText(text,center,ty+12,width-24);
    }
    chute();
    if(cargo){
      const sway=phase==='deliver'&&!lite()?Math.sin(e.elapsed*5)*4:0;
      plush(cargo,x+sway,cy+44,true);
    }
    claw(x,cy);
    if(phase==='return'&&receipt){
      const age=e.elapsed-receipt.at;
      ctx.save();ctx.globalAlpha=Arcade.clamp(1.5-age,0,1);
      box(135,390+extra*.92,108,42,19,'#102e38');
      e.text('+'+receipt.points,189,420+extra*.92,27,'#ffdc83');ctx.restore();
    }
    ctx.restore();
  };
});
