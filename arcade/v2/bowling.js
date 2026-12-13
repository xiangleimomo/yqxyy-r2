// G13 • Lakeside lanes. The host owns the campaign, fee and result.
Arcade.register('G13', () => {
  'use strict';
  const e=Arcade.start('G13','点球道定方向，再点定力度。也可用左右键移动，空格锁定。全倒加后两球，补中加下一球；第十局有奖励球。');
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const scale=lite()?1:2, sheet=new Image();
  sheet.src='assets/v2/bowling-atlas.webp';
  canvas.width=900*scale;canvas.height=600*scale;
  canvas.setAttribute('aria-label','点击球道或按空格锁定方向，再按一次确定力度。左右键移动出手位置。');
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
    audio.pronounce(w.en,()=>{message='暂无本机英语语音'});
  }
  const glossary=find('.word-reader-list');
  glossary.replaceChildren();
  for(const w of e.pool){
    const chip=document.createElement('button'), term=document.createElement('strong'), meaning=document.createElement('span');
    chip.type='button';chip.className='word-reader-chip';
    term.textContent=w.en;meaning.textContent=w.zh;chip.append(term,meaning);glossary.append(chip);
    on(chip,'click',()=>pronounce(w));
  }
  const rolls=[], frames=Array.from({length:10},()=>[]);
  let frame=0,phase='aim',aim=450,angle=0,power=.5,ball=null,rollTime=0;
  let pins=[],before=0,held=null,message='',focus=0;
  const board=document.createElement('div');
  board.className='lane-scores';board.setAttribute('aria-label','十局投球及累计得分');
  find('#mission').append(board);
  const actionButton=document.createElement('button');
  actionButton.type='button';actionButton.className='lane-action';pause.before(actionButton);
  const term=document.createElement('button');
  term.type='button';term.className='lane-reader';term.setAttribute('aria-live','polite');
  reader.replaceChildren(term);
  on(term,'click',()=>pronounce(e.pool[focus]));
  function spotlight(index){
    focus=index%e.pool.length;
    const w=e.pool[focus];
    term.textContent=w.en+' · '+w.zh;
    term.setAttribute('aria-label','听发音 '+term.textContent);
  }
  function rack(){
    pins=Array.from({length:10},(_,i)=>{
      const row=Math.floor((Math.sqrt(8*i+1)-1)/2), col=i-row*(row+1)/2;
      return {x:450+(col-row/2)*36,y:170-row*30,down:false,vx:0,vy:0,word:e.pool[i%e.pool.length],i};
    });
  }
  function scorecard(){
    let cursor=0,cumulative=0;
    const cells=frames.map((values,i)=>{
      const cell=document.createElement('span');
      const title=document.createElement('small'),marks=document.createElement('b'),total=document.createElement('strong');
      title.textContent=i+1;
      const strike=values[0]===10, spare=!strike&&values[0]+values[1]===10;
      const ready=rolls.length>=cursor+(strike||spare?3:2)&&values.length;
      marks.textContent=values.map((n,j)=>{
        if((j===1&&spare)||(j===2&&strike&&values[1]<10&&values[1]+n===10))return '/';
        return n===10?'X':n||'–';
      }).join('')||'·';
      // A cumulative score must exclude later, already resolved open frames.
      if(ready){
        const count=strike||spare?3:2;
        for(let j=0;j<count;j++)cumulative+=rolls[cursor+j];
        total.textContent=cumulative;
      }else total.textContent='·';
      if(i===frame)cell.setAttribute('aria-current','step');
      cell.append(title,marks,total);
      cursor+=values.length;
      return cell;
    });
    board.replaceChildren(...cells);
    e.hud('第 '+(frame+1)+'/10 局');
  }
  function setPhase(next){
    phase=next;
    actionButton.textContent=phase==='aim'?'锁方向':phase==='power'?'定力度':'滚动中';
    actionButton.setAttribute('aria-disabled',String(phase==='rolling'));
  }
  function action(){
    if(!e.running||e.paused||round.done)return;
    if(phase==='aim'){
      setPhase('power');message='';audio.notes([392]);
    }else if(phase==='power'){
      before=pins.filter(p=>p.down).length;
      const speed=260+power*230;
      ball={x:aim,y:535,vx:Math.sin(angle)*speed,vy:-Math.cos(angle)*speed};
      rollTime=0;setPhase('rolling');audio.notes([247,196]);
    }
  }
  on(actionButton,'click',action);
  on(actionButton,'keydown',ev=>{if(ev.repeat&&['Enter',' '].includes(ev.key))ev.preventDefault()});
  e.tap=(p,ev)=>{
    if(ev.isPrimary&&ev.button===0&&phase!=='rolling')held={id:ev.pointerId,phase,x:p.x};
  };
  e.move=p=>{if(held)held.x=p.x};
  e.release=(_,ev)=>{
    if(held?.id!==ev.pointerId)return;
    const h=held;held=null;
    if(phase!==h.phase)return;
    if(phase==='aim'){
      aim=Arcade.clamp(h.x,340,560);
      angle=Arcade.clamp((h.x-450)/600,-.25,.25);
    }
    action();
  };
  on(canvas,'pointercancel',()=>{held=null});
  on(window,'blur',()=>{held=null});
  on(pause,'click',()=>{held=null});
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')held=null});
  function settle(){
    // In frame ten X,6,4 the last ball knocks over 4, not all 10.
    const down=pins.filter(p=>p.down).length, count=down-before;
    const values=frames[frame];
    rolls.push(count);values.push(count);
    e.score=Arcade.bowlingScore(rolls);
    message=down===10?(before||values.length===2&&values[0]!==10?'补中 /':'全倒 X'):'倒下 '+count+' 瓶';
    audio.notes(down===10?[523,659,784]:[392,494]);
    if(frame<9){
      if(values[0]===10||values.length===2){frame++;rack()}
    }else{
      if(values.length===3||(values.length===2&&values[0]+values[1]<10)){
        scorecard();e.end(true,'十局完成 · '+e.score+' 分');
        const result=document.querySelector('.campaign-checkpoint,.result-banner');
        if(result)result.append(board);
        return;
      }
      if(down===10)rack();
    }
    ball=null;setPhase('aim');scorecard();
    spotlight(pins.find(p=>!p.down)?.i||0);
  }
  function fall(p,vx,vy){
    if(!pins.some(v=>v.down&&!v.cleared)){
      spotlight(p.i);audio.notes([659,523]);
    }
    p.down=true;p.vx=vx;p.vy=vy;p.time=rollTime;
  }
  e.update=dt=>{
    if(e.pressed.has(' '))action();
    if(phase==='aim'){
      aim=Arcade.clamp(aim+((e.keys.has('ArrowRight')?1:0)-(e.keys.has('ArrowLeft')?1:0))*100*dt,335,565);
      angle=Math.sin(e.elapsed*1.4)*.18;
    }else if(phase==='power')power=(Math.sin(e.elapsed*3)+1)/2;
    else{
      rollTime+=dt;ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
      for(const p of pins){
        if(!p.down&&Math.hypot(p.x-ball.x,p.y-ball.y)<28)fall(p,ball.vx*.55+(p.x-ball.x)*9,-160-power*200);
        if(p.down&&!p.cleared){
          p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.97;p.vy*=.97;
          for(const q of pins)if(!q.down&&Math.hypot(p.x-q.x,p.y-q.y)<25)fall(q,p.vx+(q.x-p.x)*6,p.vy*.7);
        }
      }
      if(rollTime>2.5){for(const p of pins)if(p.down)p.cleared=true;settle()}
    }
  };
  // Project onto the wood deck only for rendering: collisions use the original
  // unprojected 900×600 table, including pin-to-pin momentum and drag.
  function deck(x,y){
    const v=162+(y-80)*.81;
    const scale=(86+.75*(v-145))/145;
    return {x:450+(x-450)*scale,y:v,scale};
  }
  function sprite(n,x,y,size,rot){
    ctx.save();ctx.translate(x,y);ctx.rotate(rot);
    if(sheet.naturalWidth)ctx.drawImage(sheet,n%3*256,Math.floor(n/3)*256,256,256,-size/2,-size/2,size,size);
    else{
      if(n<3){e.rect(-size*.12,-size*.35,size*.24,size*.75,'ivory',9);e.circle(0,-size*.34,size*.12,'ivory')}
      else e.circle(0,0,size*.44,'#513984');
    }
    ctx.restore();
  }
  function shadow(x,y,w){
    ctx.fillStyle='#45272059';ctx.beginPath();ctx.ellipse(x,y,w,w*.27,0,0,Math.PI*2);ctx.fill();
  }
  function drawPin(p){
    const age=p.down?rollTime-p.time:0;
    if(p.cleared||age>.34||p.down&&lite())return;
    const v=deck(p.x,p.y),h=Math.max(48,66*v.scale);
    ctx.save();ctx.globalAlpha=1-age/.35;
    shadow(v.x,v.y,h*.22);
    sprite(p.i%3,v.x,v.y-h*.44,h,(p.vx>=0?1:-1)*age*5);
    ctx.restore();
  }
  // Compensate the taller mobile viewport so the ball stays round.
  let aspect=1;
  const observer=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(width&&height)aspect=width/(height*1.5);
  });
  observer.observe(canvas);
  round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function drawBall(){
    const preview=held&&phase==='aim';
    const start=preview?Arcade.clamp(held.x,340,560):aim;
    const yaw=preview?Arcade.clamp((held.x-450)/600,-.25,.25):angle;
    const v=deck(ball?.x??start,ball?.y??535);
    if(v.y<135||Math.abs(v.x-450)>170*v.scale)return;
    if(!ball){
      ctx.save();ctx.lineCap='round';ctx.lineWidth=5;ctx.strokeStyle='#12404f';
      ctx.beginPath();ctx.moveTo(v.x,v.y);
      for(let d=15;d<345;d+=15){
        const q=deck(start+Math.sin(yaw)*d,535-Math.cos(yaw)*d);
        ctx.lineTo(q.x,q.y);
      }
      ctx.stroke();ctx.strokeStyle='#fff4c3';ctx.setLineDash([5,15]);ctx.stroke();ctx.restore();
    }
    shadow(v.x,v.y,20*v.scale);
    ctx.save();ctx.translate(v.x,v.y);ctx.scale(1,aspect);
    sprite(3+frame%3,0,-17*v.scale,42*v.scale,ball&&!lite()?rollTime*6:0);ctx.restore();
  }
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,900,600);
    e.labels.length=0;
    for(let i=pins.length-1;i>=0;i--)drawPin(pins[i]);
    drawBall();
    const label=phase==='power'?'力度 '+Math.round(power*100)+'%':phase==='rolling'?'滚动中':message||'锁定方向';
    e.rect(15,24,255,52,'#102232e6',14);
    e.text(label,142,61,31,'#ffedaf');
    if(phase==='power'){
      e.rect(16,84,254,23,'#132330',12);
      e.rect(20,88,246*power,15,'#5ce3c4',8);
    }
    // One callout per unique standing word, linked to its nearest visible pin.
    const seen=new Set(),standing=[];
    for(const p of pins)if(!p.down&&!seen.has(p.word.en)){
      standing.push(p);seen.add(p.word.en);
    }
    const byX=standing.sort((a,b)=>a.x-b.x);
    const left=byX.slice(0,Math.ceil(byX.length/2));
    const right=byX.slice(left.length);
    for(const group of [left,right])for(const [i,p] of group.sort((a,b)=>a.y-b.y).entries()){
      const side=group===left?-1:1,x=450+side*304,y=163+i*101;
      const v=deck(p.x,p.y);
      ctx.beginPath();ctx.moveTo(v.x,v.y);ctx.lineTo(x-side*122,y);ctx.strokeStyle='#fff2c4bb';ctx.lineWidth=2;ctx.stroke();
      e.circle(v.x,v.y,5,'#fff9b9');e.rect(x-132,y-28,264,56,'#112330ed',16);
      ctx.save();ctx.translate(0,y);ctx.scale(1,aspect);
      e.label(p.word,x,11,245,33,'#fff4cc');ctx.restore();
      e.labels[e.labels.length-1].y=y+11;
    }
    ctx.restore();
  };
  e.state={get rolls(){return rolls},get pins(){return pins},get phase(){return phase},get frame(){return frame+1},get aim(){return aim}};
  rack();setPhase('aim');spotlight(0);scorecard();
});
