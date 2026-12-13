// G19 • Lantern Grove. Keep classic play(), wave scheduling and settlement.
ArcadeKit.playCatch=function(){
  'use strict';
  const host=round,pool=ArcadeRules.normalize(words);
  const help='左右移动篮子接住目标英文。漏接目标、接错单词或碰到紫色叉号扣一条生命。连续接对加分，每 20 秒提速一次，最高 3 级。点目标词听发音。';
  shell('G19','单词接接乐',`
    <button id="catch-target" type="button"></button>
    <div class="catch-canvas-wrap">
      <canvas id="catch-canvas" width="900" height="520" tabindex="0" aria-label="拖动篮子，或用左右键、A 和 D 移动，空格暂停"></canvas>
      <div class="catch-overlay" id="catch-overlay">
        <h2>单词接接乐</h2>
        <p>接住目标词，避开错词和紫色叉号。连续接对有加分。拖动篮子，或用左右键移动。</p>
        <button type="button" class="primary" id="catch-start">开始游戏</button>
      </div>
    </div>
    <div class="grove-note" role="status"></div>
    <div class="catch-controls">
      <button id="catch-left" type="button" data-move="ArrowLeft" aria-label="向左移动">向左</button>
      <button id="catch-right" type="button" data-move="ArrowRight" aria-label="向右移动">向右</button>
      <button id="catch-pause" type="button">暂停</button>
      <button id="catch-sound" type="button">声音开</button>
    </div>`,help);
  const stage=document.querySelector('.stage'),find=q=>stage.querySelector(q);
  const canvas=find('#catch-canvas'),ctx=canvas.getContext('2d'),overlay=find('#catch-overlay');
  const targetButton=find('#catch-target'),pause=find('#catch-pause'),sound=find('#catch-sound'),note=find('.grove-note');
  const audio=ArcadeKit.sound(host.abort.signal);
  ArcadeKit.quality(stage,host.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite'),density=lite()?1:2;
  const sheet=new Image();sheet.src='assets/v2/catch-atlas.webp';
  canvas.width=900*density;canvas.height=520*density;
  let target=pool[0],objects=[],score=0,lives=3,combo=0,completed=0,level=1,x=450,elapsed=0,spawn=0;
  let running=false,paused=false,last=0,drag=null,flash=null,aspect=1,unit=1;
  const keys=new Set(),held=new Map(),buttons=[...stage.querySelectorAll('[data-move]')];
  const observer=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    aspect=width*520/(900*height);unit=Math.max(1,900/width);
  });
  observer.observe(canvas);
  host.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  const valid=()=>round===host&&!host.done;
  const active=()=>valid()&&running&&!paused;
  const clamp=v=>Math.max(58,Math.min(842,v));
  function soundLabel(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  soundLabel();on(sound,'click',()=>{audio.toggle();soundLabel()});
  on(targetButton,'click',()=>audio.pronounce(target.en,()=>{note.textContent='暂无本机英语语音'}));
  function hud(){
    if(!valid())return;
    updateScore('得分 '+score+' · 生命 '+lives+' · '+level+' 级');
    targetButton.textContent=target.en+' · '+target.zh;
    targetButton.setAttribute('aria-label','点读目标 '+targetButton.textContent);
  }
  function clear(){
    drag=null;keys.clear();held.clear();buttons.forEach(b=>b.classList.remove('pressed'));
  }
  function end(win){
    if(!valid()||!running)return;
    clear();running=false;
    finish('G19',score,win?'本盘全部目标词接取完成！':'游戏结束',win);
  }
  function lose(reason){
    lives--;combo=0;flash={time:elapsed,good:false,x};
    note.textContent=reason+' · 生命 −1';audio.notes([330,220],.12);
    hud();if(!lives)end(false);
  }
  function collect(){
    const add=10+Math.min(combo,5)*5;
    combo++;score+=add;completed++;flash={time:elapsed,good:true,x,add};
    note.textContent=target.en+' +'+add+(combo>1?' · 连击 ×'+combo:'');
    audio.notes([523,659+combo*20],.11);
    if(completed===pool.length){end(true);return}
    target=pool[completed];objects=[];hud();
  }
  function generate(){
    const penalty=Math.random()<.1;
    const word=Math.random()<.55?target:pool[Math.floor(Math.random()*pool.length)];
    const width=penalty?44:Math.max(76,word.en.length*15+22);
    objects.push({x:width/2+Math.random()*(900-width),y:-25,width,word,penalty,
      speed:100+level*20+Math.random()*20,skin:Math.floor(elapsed*3)%3});
    spawn=Math.max(.45,1.2-level*.07);
  }
  function down(key){return keys.has(key)||held.has(key)}
  function update(dt){
    if(!active())return;
    elapsed+=dt;spawn-=dt;
    const speed=Math.min(3,1+Math.floor(elapsed/20));
    if(speed!==level){level=speed;hud()}
    if(down('ArrowLeft')||keys.has('a'))x-=470*dt;
    if(down('ArrowRight')||keys.has('d'))x+=470*dt;
    x=clamp(x);
    if(spawn<=0)generate();
    for(const o of objects){
      const before=o.y;o.y+=o.speed*dt;
      if(before+19<440&&o.y+19>=440&&Math.abs(o.x-x)<o.width/2+45){
        o.remove=true;
        if(o.penalty)lose('碰到叉号');
        else if(o.word.en!==target.en)lose('接错 '+o.word.en);
        else {collect();return}
      }else if(o.y>520){
        o.remove=true;
        if(!o.penalty&&o.word.en===target.en)lose('漏接 '+o.word.en);
      }
      if(!active())return;
    }
    objects=objects.filter(o=>!o.remove);
  }
  function toggle(){
    if(!running||!valid())return;
    paused=!paused;clear();overlay.hidden=!paused;
    overlay.innerHTML='<h2>已暂停</h2><p>按空格或点「继续」回到果园。</p>';
    pause.textContent=paused?'继续':'暂停';
    if(!paused){resume();canvas.focus({preventScroll:true})}
  }
  on(find('#catch-start'),'click',()=>{
    running=true;overlay.hidden=true;canvas.focus({preventScroll:true});resume();
  });
  on(pause,'click',toggle);
  on(window,'blur',()=>{clear();if(active())toggle()});
  on(document,'visibilitychange',()=>{if(document.hidden&&active())toggle()});
  on(window,'keydown',ev=>{
    const key=ev.key.length===1?ev.key.toLowerCase():ev.key;
    if(!running||!valid()||!['ArrowLeft','ArrowRight',' ','a','d','p'].includes(key))return;
    if(key===' '&&ev.target.closest?.('button'))return;
    ev.preventDefault();
    if(key===' '||key==='p'){if(!ev.repeat)toggle()}
    else if(active())keys.add(key);
  });
  on(window,'keyup',ev=>keys.delete(ev.key.length===1?ev.key.toLowerCase():ev.key));
  function pointer(ev){
    const r=canvas.getBoundingClientRect();
    x=clamp((ev.clientX-r.left)/r.width*900);
  }
  on(canvas,'pointerdown',ev=>{
    if(!active()||ev.button!==0||!ev.isPrimary)return;
    ev.preventDefault();drag=ev.pointerId;canvas.setPointerCapture(drag);pointer(ev);
  });
  on(canvas,'pointermove',ev=>{
    if(active()&&(drag===ev.pointerId||ev.pointerType==='mouse'))pointer(ev);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    on(canvas,type,ev=>{if(drag===ev.pointerId)drag=null});
  }
  for(const b of buttons){
    const key=b.dataset.move;
    function press(id){held.set(key,id);b.classList.add('pressed')}
    function release(id){
      if(held.get(key)!==id)return;
      held.delete(key);b.classList.remove('pressed');
    }
    on(b,'pointerdown',ev=>{
      if(!active()||ev.button!==0||held.has(key))return;
      ev.preventDefault();b.setPointerCapture(ev.pointerId);press(ev.pointerId);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])on(b,type,ev=>release(ev.pointerId));
    on(b,'keydown',ev=>{
      if(!['Enter',' '].includes(ev.key))return;
      ev.preventDefault();if(active()&&!ev.repeat&&!held.has(key))press('keyboard');
    });
    on(b,'keyup',ev=>{if(['Enter',' '].includes(ev.key))release('keyboard')});
    on(b,'blur',()=>release('keyboard'));
    on(b,'click',ev=>{if(!ev.detail&&active()&&!held.has(key))x=clamp(x+(key==='ArrowLeft'?-30:30))});
  }
  stage.addEventListener('touchcancel',ev=>{
    if(ev.targetTouches.length)return;
    if(ev.target===canvas)drag=null;
    const key=ev.target.dataset.move;
    if(key&&typeof held.get(key)==='number'){held.delete(key);ev.target.classList.remove('pressed')}
  },{capture:true,passive:true,signal:host.abort.signal});
  function sprite(rect,left,top,w,h){
    ctx.drawImage(sheet,...rect,left,top,w,h);
  }
  function box(left,top,w,h,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(left,top,w,h,8);ctx.fill();
  }
  function falling(o){
    const x0=o.x,y0=o.y;
    if(o.penalty){
      const w=Math.max(56,24*unit),h=w*.72*aspect;
      if(sheet.naturalWidth)sprite([524,300,230,165],x0-w/2,y0+19-h,w,h);
      else{
        box(x0-30,y0-21,60,40,'#572453');ctx.fillStyle='#ffcbe8';
        ctx.font='bold 32px system-ui';ctx.fillText('×',x0,y0);
      }
      return;
    }
    // The readable plaque may extend beyond the physical catch zone; its
    // short gold underline shows the exact original collision width.
    const font=Math.max(20,14*unit);
    ctx.font='750 '+font+'px system-ui';
    const w=Math.max(o.width,Math.min(515,ctx.measureText(o.word.en).width+font*1.4));
    const h=Math.max(37,1.97*font*aspect);
    const cx=Arcade.clamp(x0,w/2,900-w/2),cy=y0+19-h/2;
    const lamp=Math.max(42,15*unit);
    if(sheet.naturalWidth){
      sprite([296,253,176,249],x0-lamp/2,cy-h/2-lamp*aspect*1.08,lamp,lamp*aspect*1.42);
      sprite([o.skin*256+7,80,242,106],cx-w/2,cy-h/2,w,h);
    }else box(cx-w/2,cy-h/2,w,h,'#fff1d1');
    ctx.save();ctx.translate(cx,cy);ctx.scale(1,aspect);
    ctx.fillStyle='#392315';ctx.fillText(o.word.en,0,0,w-font*.75);ctx.restore();
    ctx.fillStyle='#ffdc86';ctx.fillRect(x0-o.width/2,y0+16,o.width,3);
  }
  function basket(){
    const h=58*aspect;
    ctx.beginPath();ctx.ellipse(x,440+h*.72,58,h*.13,0,0,Math.PI*2);
    ctx.fillStyle='#22100999';ctx.fill();
    if(sheet.naturalWidth)sprite([6,329,244,114],x-58,440-h*.22,116,h);
    else box(x-51,440,102,38,'#eb9844');
    ctx.fillStyle='#fff5b8';ctx.fillRect(x-45,438,90,3);
  }
  function draw(){
    ctx.save();ctx.setTransform(density,0,0,density,0,0);
    ctx.clearRect(0,0,900,520);ctx.textAlign='center';ctx.textBaseline='middle';
    if(!lite()){
      ctx.fillStyle='#fff4a788';
      for(let i=0;i<22;i++){
        const t=i*3+elapsed*(.25+i%3*.12);
        ctx.beginPath();ctx.arc((83*i+15*Math.cos(t)+900)%900,50+(i*139%353)+12*Math.sin(t),1.4+i%3*.6,0,Math.PI*2);ctx.fill();
      }
    }
    for(const o of objects)falling(o);
    basket();
    if(flash&&elapsed-flash.time<.58){
      const age=(elapsed-flash.time)/.58;
      ctx.save();ctx.translate(Arcade.clamp(flash.x,65,835),396-(lite()?0:age*42));
      ctx.scale(1,aspect);
      box(-60,-23,120,46,flash.good?'#104832':'#732b49');
      ctx.fillStyle='#ffefc7';ctx.font='bold 31px system-ui';
      ctx.fillText(flash.good?'+'+flash.add:'−1',0,0);ctx.restore();
    }
    ctx.restore();
  }
  function frame(t){
    if(!active())return;
    const dt=Math.max(0,Math.min(.04,(t-last)/1000));last=t;update(dt);
    if(active()){draw();host.frame=requestAnimationFrame(frame)}
  }
  function resume(){
    cancelAnimationFrame(host.frame);last=performance.now();host.frame=requestAnimationFrame(frame);
  }
  note.textContent='接目标词，避开紫色叉号';hud();
};
