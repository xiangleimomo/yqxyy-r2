// G10 — one minute on the reef. The campaign provides the bank and owns settlement.
Arcade.register('G10', () => {
  'use strict';
  const e=Arcade.start('G10','点海面选位置下钩，或用左右键移动、空格下钩。咬钩后按住收线，太紧松手，太松按住。60 秒内钓到 5 条目标鱼。',[{key:' ',label:'下钩'}]);
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const kit=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const scale=lite()?1:2, sheet=new Image();
  sheet.src='assets/v2/fishing-fish.webp';
  canvas.width=900*scale;canvas.height=600*scale;
  canvas.setAttribute('aria-label','左右方向键移动船，空格下钩，咬钩后按住或松开空格控制张力，P 暂停。');
  let x=450,y=120,phase='idle',cargo=null,tension=.45,caught=0;
  let fish=Array.from({length:12},(_,i)=>({
    x:Arcade.rand(50,850),y:Arcade.rand(230,530),vx:(i%2?1:-1)*Arcade.rand(35,75),
    word:e.pool[i%e.pool.length],skin:i%6
  }));
  const reader=find('.word-reader-focus'), action=find('[data-key=" "]'), pause=find('#arcade-pause');
  let lastSecond=-1,lastHint='',lastMeter=-1,held=false,toast=null;
  const makeButton=(container,style)=>{
    const button=document.createElement('button');
    button.type='button';button.className=style;container.append(button);return button;
  };
  const sound=makeButton(find('.arcade-actions'),'reef-sound');
  function label(){sound.textContent=kit.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(kit.enabled))}
  label();on(sound,'click',()=>{kit.toggle();label()});
  function speak(word){
    const text=word.en+' · '+word.zh;
    reader.textContent=text;
    kit.pronounce(word.en,()=>{if(reader.textContent===text)reader.textContent+=' · 暂无本机语音'});
  }
  [...stage.querySelectorAll('.word-reader-chip')].forEach((chip,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className=chip.className;button.append(...chip.childNodes);chip.replaceWith(button);
    on(button,'click',()=>speak(e.pool[i]));
  });
  const target=makeButton(find('#mission'),'reef-goal');
  on(target,'click',()=>speak(e.target));
  const panel=document.createElement('div');
  panel.className='reef-meter';
  panel.innerHTML='<span role="status"></span><output aria-live="off"></output><div aria-hidden="true"><i></i></div>';
  find('#mission').after(panel);
  const hint=panel.querySelector('span'), value=panel.querySelector('output'), marker=panel.querySelector('i');
  function hud(){
    lastSecond=Math.max(0,60-Math.floor(e.elapsed));
    e.hud('目标鱼 '+caught+'/5 · '+lastSecond+' 秒');
  }
  function mission(){
    e.target=Arcade.pick(fish).word;
    target.textContent='目标  '+e.target.en+' · '+e.target.zh;
    target.setAttribute('aria-label',target.textContent+'，点此听发音');
    hud();
  }
  function feedback(){
    const reel=phase==='reel';
    const text=phase==='idle'?'左右移动 · 点海面下钩':phase==='down'?'鱼钩下沉中':phase==='up'?'空钩收回中':
      tension>=.72?'偏紧 · 松手':tension<=.3?'偏松 · 按住':'适中 · 交替按松';
    if(text!==lastHint){
      hint.textContent=lastHint=text;
      action.textContent=reel?'按住收线':phase==='idle'?'下钩':'等待咬钩';
      if(phase==='up')action.textContent='回收中';
      panel.classList.toggle('reeling',reel);
    }
    const n=reel?Math.round(tension*100):-1;
    if(lastMeter!==n){
      lastMeter=n;value.textContent=reel?'张力 '+n+'%':'';
      marker.style.left=Arcade.clamp(n,0,100)+'%';
    }
  }
  function settle(win){
    e.end(win,win?'钓鱼任务完成！':'钓鱼时间结束');
    app.querySelector('#campaign-next,.result-banner button')?.focus({preventScroll:true});
  }
  function cast(){
    if(phase!=='idle')return;
    phase='down';reader.textContent='留意咬钩提示';kit.notes([493,330],.12);feedback();
  }
  mission();feedback();
  reader.textContent='点击目标词或下方词条听发音';
  e.tap=p=>{if(phase==='idle'){x=Arcade.clamp(p.x,40,860);cast()}};
  e.move=p=>{if(phase==='idle')x=Arcade.clamp(p.x,40,860)};
  // The shared core captures touch/pen on the action button. Keyboard activation
  // while the button itself has focus must also keep the full press duration.
  function release(){held=false}
  on(action,'keydown',event=>{
    if(!['Enter',' '].includes(event.key))return;
    event.preventDefault();
    if(e.running&&!e.paused&&!event.repeat){held=true;cast()}
  });
  on(action,'keyup',event=>{if(['Enter',' '].includes(event.key))release()});
  on(action,'blur',release);
  on(action,'click',event=>{if(!event.detail&&e.running&&!e.paused)cast()});
  on(window,'blur',release);on(pause,'click',release);
  on(window,'keydown',event=>{if(event.key.toLowerCase()==='p')release()});
  on(document,'visibilitychange',()=>{if(document.hidden&&e.running&&!e.paused&&!round.done)pause.click()});
  on(find('#arcade-start'),'click',()=>{e.keys.clear();e.pressed.clear()});
  e.update=dt=>{
    for(const f of fish){f.x+=f.vx*dt;if(f.x<35||f.x>865)f.vx*=-1}
    if(phase==='idle'){
      x=Arcade.clamp(x+(Number(e.keys.has('ArrowRight'))-Number(e.keys.has('ArrowLeft')))*220*dt,40,860);
      if(e.pressed.has(' '))cast();
    }else if(phase==='down'){
      y+=160*dt;
      const f=fish.find(i=>Math.hypot(i.x-x,i.y-y)<32);
      if(f){
        cargo=f;fish=fish.filter(i=>i!==f);tension=.45;phase='reel';
        kit.notes([659,880]);reader.textContent='咬钩了  '+f.word.en+' · '+f.word.zh;
      }else if(y>=555){phase='up';reader.textContent='没咬钩，再试一次'}
    }else if(phase==='reel'){
      const pull=held||e.keys.has(' ')||e.pointer.down;
      tension+=(pull ? .55 : -.3)*dt+.1*Math.sin(e.elapsed*6)*dt;
      y-=(pull?95:10)*dt;
      if(tension<=0||tension>=1){
        reader.textContent=(tension<=0?'太松':'太紧')+'，鱼跑了 · '+cargo.word.en;
        fish.push({...cargo,x,y});cargo=null;phase='up';kit.notes([330,220]);
      }else if(y<=120){
        const correct=cargo.word.en===e.target.en,points=correct?150:30;
        if(correct)caught++;
        e.score+=points;toast={at:e.elapsed,points};
        reader.textContent=(correct?'钓到目标 ':'非目标 ')+cargo.word.en+'  +'+points;
        kit.notes(correct?[523,659,784,1047]:[392,330]);
        fish.push({...cargo,x:Arcade.rand(50,850),y:Arcade.rand(250,500)});
        cargo=null;phase='idle';mission();
        if(caught>=5){settle(true);return}
      }
    }else{
      y-=250*dt;
      if(y<=120){y=120;phase='idle'}
    }
    if(Math.max(0,60-Math.floor(e.elapsed))!==lastSecond)hud();
    feedback();
    if(e.elapsed>=60)settle(caught>=5);
  };
  e.state={get phase(){return phase},get fish(){return fish},get x(){return x},get y(){return y},
    get tension(){return tension},get caught(){return caught},get cargo(){return cargo}};

  // The square-ish phone view adds vertical room for labels. Physics stays in
  // the 900×600 source coordinates; the shared pointer reader uses that space.
  let height=600, compact=false;
  const portrait=matchMedia('(orientation:portrait) and (max-width:640px)');
  on(window,'resize',()=>{
    if(!portrait.matches){height=600;canvas.height=600*scale}
  });
  const resize=new ResizeObserver(()=>{
    if(!canvas.clientWidth)return;
    compact=canvas.clientWidth<570;
    height=portrait.matches?Math.max(600,Math.round(900*canvas.clientHeight/canvas.clientWidth)):600;
    if(canvas.height!==height*scale)canvas.height=height*scale;
  });
  resize.observe(canvas);round.abort.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  const project=py=>py*height/600;
  function box(x,y,w,h,r,paint){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=paint;ctx.fill();
  }
  function stroke(path,color,width){
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(new Path2D(path));
  }
  function boat(){
    ctx.save();ctx.translate(x,project(102));
    if(!lite())ctx.translate(0,Math.sin(e.elapsed*2.2)*1.6);
    ctx.fillStyle='#12476066';ctx.beginPath();ctx.ellipse(0,4,67,6,0,0,Math.PI*2);ctx.fill();
    const hull=new Path2D('M-55 -18 Q-10 -12 58 -22 Q47 4 28 4 L-35 4 Q-48 1 -55 -18');
    const red=ctx.createLinearGradient(0,-22,0,5);
    ['#fff9e3','#ffcc78','#ef6346','#952e26'].forEach((c,i)=>red.addColorStop(i/3,c));
    ctx.fillStyle=red;ctx.fill(hull);ctx.strokeStyle='#722d20';ctx.lineWidth=1.6;ctx.stroke(hull);
    stroke('M-48 -11 Q-4 -6 46 -13','#fff2c5',3);
    box(-21,-43,46,26,5,'#fff5d2');box(-15,-38,14,13,3,'#216177');box(4,-38,14,13,3,'#22647b');
    box(-26,-48,55,6,3,'#b54d31');box(-14,-61,9,13,2,'#284958');
    box(-16,-63,13,5,2,'#ffb95f');
    stroke('M24 -16 L30 -28 L43 -28 L47 -17','#704a30',2.5);
    ctx.restore();
  }
  function swimmer(f,px,py){
    if(!sheet.naturalWidth)return;
    ctx.save();ctx.translate(px,py);
    if(f.vx>0)ctx.scale(-1,1);
    if(!lite())ctx.rotate(.045*Math.sin(e.elapsed*4+f.skin));
    ctx.drawImage(sheet,f.skin%3*256,Math.floor(f.skin/3)*256,256,256,-47,-47,94,94);
    ctx.restore();
  }
  const anchors=new WeakMap();
  function placards(group){
    // Search around each fish; prefer a short leader and never truncate a term.
    const occupied=[], labelSize=compact?27:21;
    ctx.font='bold '+labelSize+'px system-ui';ctx.textAlign='center';
    const bodies=group.map(({x,y})=>({x,y,w:76,h:48}));
    for(const {f,x,y} of group){
      const text=f.word.en;
      const lines=text.length>9?[text.slice(0,Math.ceil(text.length/2)),text.slice(Math.ceil(text.length/2))]:[text];
      const w=Math.min(184,Math.max(74,Math.max(...lines.map(t=>ctx.measureText(t).width))+18));
      const h=lines.length*labelSize+10;
      const previous=anchors.get(f);
      let best=null;
      // Keep the previous leader when clear, so labels do not jump at a tie.
      for(let n=previous?-1:0;n<offsets.length;n++){
        const offset=n<0?previous:offsets[n];
        const [dx,dy]=offset;
        const px=Arcade.clamp(x+dx,6+w/2,894-w/2);
        const py=Arcade.clamp(y+dy*(h/2+30),project(132)+h/2,height-h/2-5);
        const overlap=p=>Math.abs(px-p.x)<(p.w+w)/2+3 && Math.abs(py-p.y)<(p.h+h)/2+2;
        const cost=Math.abs(px-x)+Math.abs(py-y)+
          (occupied.some(overlap)?5000:0)+(bodies.some(overlap)?620:0);
        if(!best||cost<best.cost)best={x:px,y:py,w,h,cost,offset};
        if(cost<=h/2+30||(n<0&&cost<190))break;
      }
      anchors.set(f,best.offset);
      occupied.push(best);
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(best.x,best.y);ctx.strokeStyle='#ffeec3cc';ctx.lineWidth=2;ctx.stroke();
      e.labels.push({x,y:y*600/height+5,text,word:f.word},{x:best.x,y:best.y*600/height+5,text,word:f.word});
      best.lines=lines;
    }
    group.forEach(({f,x,y})=>swimmer(f,x,y));
    occupied.forEach(p=>{
      box(p.x-p.w/2,p.y-p.h/2,p.w,p.h,10,'#052035f2');
      ctx.lineWidth=1.4;ctx.strokeStyle='#94ded6';ctx.stroke();
      ctx.fillStyle='#fffde8';ctx.textBaseline='middle';
      p.lines.forEach((line,i)=>ctx.fillText(line,p.x,p.y+(i-(p.lines.length-1)/2)*labelSize,p.w-12));
    });
  }
  const offsets=[1,-1,2,-2,3,-3].flatMap(k=>[0,75,-75,150,-150,225,-225].map(dx=>[dx,k]));
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,900,height);
    e.labels.length=0;
    const group=fish.map(f=>({f,x:f.x,y:project(f.y)}));
    if(cargo)group.unshift({f:cargo,x,y:project(y)});
    ctx.save();ctx.lineCap='round';
    if(phase==='idle')ctx.setLineDash([3,10]);
    ctx.beginPath();ctx.moveTo(x,project(105));ctx.lineTo(x,project(phase==='idle'?555:y));
    ctx.strokeStyle=phase==='idle'?'#fff6c7a0':'#082b3fc9';ctx.lineWidth=phase==='idle'?3:5;ctx.stroke();
    if(phase!=='idle'){ctx.lineWidth=2.5;ctx.strokeStyle='#ffeeb7';ctx.stroke()}
    ctx.restore();placards(group);
    ctx.save();ctx.translate(x,project(y));
    if(!cargo){
      box(-6,-6,12,13,6,'#ff8452');
      stroke('M0 5 L0 14 Q-1 26 -11 20 L-13 15','#fefbdc',3.5);
    }else{
      ctx.lineWidth=3;ctx.strokeStyle='#fff1a1';ctx.beginPath();ctx.ellipse(0,0,43,34,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
    boat();
    if(toast&&e.elapsed-toast.at<1.4){
      const px=Arcade.clamp(x+85,65,834);
      box(px-52,16,104,40,17,'#08374bde');
      ctx.textBaseline='alphabetic';e.text('+'+toast.points,px,45,27,'#fff2b6');
    }
    ctx.restore();
  };
});
