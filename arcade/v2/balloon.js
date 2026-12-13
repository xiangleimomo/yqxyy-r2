// G12 • Sky Parade. The host owns the campaign, fee and result.
Arcade.register('G12', () => {
  'use strict';
  const e=Arcade.start('G12','60 秒内点破目标英文气球，每个 50 分。点错或漏掉目标扣生命。左右键移动光标，空格选中上方首个气球。');
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const scale=lite()?1:2, sheet=new Image();
  sheet.src='assets/v2/balloon-atlas.webp';
  canvas.width=900*scale;canvas.height=600*scale;
  canvas.setAttribute('aria-label','点击气球，或左右移动光标，空格点破高亮气球。');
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
    audio.pronounce(w.en,()=>{reader.textContent='暂无本机英语语音'});
  }
  const task=document.createElement('button');
  task.type='button';task.className='balloon-current';
  find('#mission').append(task);on(task,'click',()=>pronounce(e.target));
  const glossary=find('.word-reader-list');
  glossary.replaceChildren();
  for(const w of e.pool){
    const chip=document.createElement('button'), term=document.createElement('strong'), meaning=document.createElement('span');
    chip.type='button';chip.className='word-reader-chip';
    term.textContent=w.en;meaning.textContent=w.zh;chip.append(term,meaning);glossary.append(chip);
    on(chip,'click',()=>pronounce(w));
  }
  let balloons=[],spawn=0,aim=450,serial=0,held=null,flash=null,timer=-1;
  let height=600,unit=1;
  const resize=()=>{
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(!w||!h)return;
    height=900*h/w;unit=Math.max(1,900/w);
    canvas.height=Math.ceil(height*scale);
  };
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);resize();
  round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  const clock=document.createElement('b');
  task.before(clock);
  task.setAttribute('aria-live','polite');
  function mission(){
    task.textContent=e.target.en+' · '+e.target.zh;
    task.setAttribute('aria-label','点击听目标发音 '+task.textContent);
  }
  function tick(){
    const left=Math.max(0,60-Math.floor(e.elapsed));
    if(timer===left)return;
    timer=left;clock.textContent=left+' 秒';clock.classList.toggle('urgent',left<=10);
  }
  mission();tick();
  reader.textContent='点击目标词听发音';
  function penalty(b,miss){
    if(e.invincible>0)return;
    reader.textContent=(miss?'漏掉目标':'点错了')+' · '+b.word.en+' −1';
    audio.notes([330,247]);e.hit();
  }
  function pop(b){
    if(!e.running||e.paused||!balloons.includes(b))return;
    balloons.splice(balloons.indexOf(b),1);
    const ok=b.word.en===e.target.en;
    flash={x:b.x,y:b.y,ok,time:e.elapsed};
    if(ok){
      e.score+=50;audio.notes([523,784]);
      reader.textContent=b.word.en+' · '+b.word.zh+'  +50';
      e.nextWord();mission();
    }else penalty(b,false);
    e.hud();
  }
  function at(p){
    // An explicit printed tag is also a target, even when it overhangs the balloon.
    for(let i=balloons.length-1;i>=0;i--){
      const b=balloons[i],r=b.tag;
      if(r&&Math.abs(p.x-r.x)<=r.w/2&&Math.abs(p.y*height/600-r.y)<=r.h/2)return b;
    }
    return [...balloons].reverse().find(b=>Math.hypot(p.x-b.x,(p.y-b.y)*.8)<45);
  }
  e.tap=(p,ev)=>{
    if(!ev)return pop(at(p));
    if(ev.isPrimary&&ev.button===0)held={id:ev.pointerId,b:at(p),x:ev.clientX,y:ev.clientY};
  };
  e.release=(_,ev)=>{
    if(held?.id!==ev.pointerId)return;
    const h=held;held=null;
    if(Math.hypot(ev.clientX-h.x,ev.clientY-h.y)<22)pop(h.b);
  };
  on(canvas,'pointercancel',ev=>{if(held?.id===ev.pointerId)held=null});
  on(window,'blur',()=>{held=null});
  on(pause,'click',()=>{held=null});
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')held=null});
  function aimed(){
    return balloons.filter(b=>Math.abs(b.x-aim)<45).sort((a,b)=>a.y-b.y)[0];
  }
  e.update=dt=>{
    tick();spawn-=dt;
    if(spawn<=0){
      balloons.push({x:Arcade.rand(65,835),y:650,speed:Arcade.rand(55,90)+e.elapsed,
        word:Math.random()<.6?e.target:Arcade.pick(e.pool),phase:Math.random()*6,skin:serial++%6});
      spawn=.75;
    }
    for(const b of balloons){
      b.y-=b.speed*dt;b.x+=Math.sin(e.elapsed*2+b.phase)*15*dt;
      if(b.y<-60){
        b.remove=true;
        if(b.word.en===e.target.en)penalty(b,true);
        if(!e.running)return;
      }
    }
    balloons=balloons.filter(b=>!b.remove);
    aim=Arcade.clamp(aim+((e.keys.has('ArrowRight')?1:0)-(e.keys.has('ArrowLeft')?1:0))*300*dt,30,870);
    if(e.pressed.has(' '))pop(aimed());
    if(e.running&&e.elapsed>=60)e.end(true,'气球挑战完成！');
  };
  const colors=['#df5b43','#f4b52c','#278fba','#995be9','#f4708d','#50ab65'];
  function paint(b,focused){
    const x=b.x,y=b.y*height/600,r=Math.max(60,23*unit),t=lite()?0:Math.sin(e.elapsed*3+b.phase)*9;
    ctx.beginPath();ctx.moveTo(x,y+r*.7);ctx.bezierCurveTo(x+t,y+r,x-t,y+r*1.35,x+6,y+r*1.65);
    ctx.strokeStyle='#47254799';ctx.lineWidth=1.5*unit;ctx.stroke();
    if(focused){
      ctx.beginPath();ctx.ellipse(x,y,r*.86,r,0,0,Math.PI*2);
      ctx.lineWidth=4*unit;ctx.strokeStyle='#ffe595';ctx.stroke();
    }
    if(sheet.naturalWidth)ctx.drawImage(sheet,b.skin%3*256,Math.floor(b.skin/3)*256,256,256,x-r,y-r,2*r,2*r);
    else e.circle(x,y,r*.78,colors[b.skin]);
  }
  function tag(b,used){
    const size=Math.max(19,13*unit),h=size*1.43;
    ctx.font='600 '+size+'px "Segoe UI",sans-serif';
    const w=Math.min(310,Math.max(68,ctx.measureText(b.word.en).width+size));
    const x=Arcade.clamp(b.x,w/2+3,897-w/2),cy=b.y*height/600;
    let y=Arcade.clamp(cy,h/2+1,height-h/2-1);
    for(const step of [0,1,-1,2,-2,3,-3]){
      const probe=Arcade.clamp(cy+step*(h+4),h/2+1,height-h/2-1);
      if(used.every(r=>Math.abs(x-r.x)>(w+r.w)/2+3||Math.abs(probe-r.y)>h+3)){y=probe;break}
    }
    if(y!==cy){
      ctx.beginPath();ctx.moveTo(b.x,cy);ctx.lineTo(x,y);ctx.strokeStyle='#fff4ce';ctx.lineWidth=2*unit;ctx.stroke();
    }
    used.push(b.tag={x,y,w,h});
    e.rect(x-w/2,y-h/2,w,h,'#171734eb',h/2);
    e.label(b.word,x,y+size*.35,w-size*.55,size,'#fff8e4');
    e.labels[e.labels.length-1].y*=600/height;
  }
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,900,height);
    e.labels.length=0;
    const focus=aimed(),used=[];
    ctx.beginPath();ctx.moveTo(aim,height);ctx.lineTo(aim,focus?focus.y*height/600:0);
    ctx.strokeStyle='#fffbd280';ctx.lineWidth=2*unit;ctx.setLineDash([6*unit,6*unit]);ctx.stroke();ctx.setLineDash([]);
    for(const b of balloons)paint(b,b===focus);
    for(const b of balloons){
      b.tag=null;
      if(b.y>=0&&b.y<=600)tag(b,used);
    }
    ctx.beginPath();ctx.moveTo(aim-10*unit,height);ctx.lineTo(aim,height-14*unit);ctx.lineTo(aim+10*unit,height);
    ctx.fillStyle='#ffeb93';ctx.fill();
    if(flash&&!lite()){
      const d=(e.elapsed-flash.time)*2.6;
      if(d<1){
        ctx.globalAlpha=1-d;
        for(let i=0;i<10;i++){
          const r=40+d*80;
          e.circle(flash.x+Math.cos(i*.628)*r,flash.y*height/600+Math.sin(i*.628)*r+d*d*30,4*unit,
            flash.ok?(i%2?'#ffe386':'#fffceb'):'#e14547');
        }
      }
    }
    ctx.restore();
  };
  e.state={get balloons(){return balloons},get aim(){return aim}};
});
