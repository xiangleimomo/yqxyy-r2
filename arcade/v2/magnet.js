// G15 • Flux Lab. The host owns the campaign, fee and result.
Arcade.register('G15', () => {
  'use strict';
  const e=Arcade.start('G15','按顺序接住字母，每个加 30 分，碰错扣 5 分。拖动磁铁，或用方向键移动、按住空格吸附。90 秒内拼完本组词。');
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const density=lite()?1:2;
  canvas.width=900*density;canvas.height=600*density;
  canvas.setAttribute('aria-label','方向键移动，按住空格吸附。也可拖动磁铁或点按移动。');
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
  const sheet=new Image();
  sheet.src='assets/v2/magnet-atlas.webp';
  const player={x:450,y:320},pull=document.createElement('button');
  pull.type='button';pull.textContent='按住吸附';pull.className='flux-pull';pause.before(pull);
  // Keep the host’s first prompt, then cover every remaining term once.
  const queue=[e.target,...ArcadeRules.shuffle(e.pool.slice(1))];
  let letters=[],index=0,completed=0,drag=null,hold=null,flash=null,lastHud='',feedbackUntil=0;
  let aspect=1,radius=28;
  const observer=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    aspect=width/(1.5*height);
    radius=Arcade.clamp(12*900/width,27,35);
  });
  observer.observe(canvas);
  round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function hud(){
    const text=completed+'/'+queue.length+' 词 · '+Math.max(0,90-Math.floor(e.elapsed))+' 秒';
    const key=e.score+':'+text;
    if(key!==lastHud){e.hud(text);lastHud=key}
  }
  function prompt(){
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
  function setup(){
    e.target=queue[completed];index=0;letters=[];
    for(const ch of [...e.target.en,...'aeiouxyz']){
      // Avoid a free catch on load. Limit placement work for dense long words.
      let spot,best=-1;
      for(let n=0;n<36;n++){
        const p={x:Arcade.rand(70,830),y:Arcade.rand(90,530)};
        let space=Arcade.dist(player,p)-45;
        for(const tile of letters)space=Math.min(space,Arcade.dist(tile,p));
        if(space>best){best=space;spot=p}
        if(space>=82)break;
      }
      letters.push({...spot,ch,vx:Arcade.rand(-20,20),vy:Arcade.rand(-20,20),cool:0,skin:letters.length%3});
    }
    prompt();hud();
  }
  const active=()=>e.running&&!e.paused&&!round.done;
  function pulling(){return active()&&(e.keys.has(' ')||hold!==null||drag?.moved===true)}
  function resetInput(){
    drag=null;hold=null;e.pointer.down=false;e.keys.delete(' ');pull.classList.remove('engaged');
  }
  on(window,'blur',resetInput);on(pause,'click',resetInput);
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')resetInput()});
  on(pull,'pointerdown',ev=>{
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
    if(active()&&['Enter',' '].includes(ev.key)){ev.preventDefault();if(!ev.repeat)hold='key'}
  });
  on(pull,'keyup',()=>{if(hold==='key')hold=null});
  on(pull,'blur',()=>{if(hold==='key')hold=null});
  function place(p){
    player.x=Arcade.clamp(p.x,30,870);player.y=Arcade.clamp(p.y,70,565);
  }
  e.tap=(p,ev)=>{
    if(!ev.isPrimary||ev.button!==0||drag)return;
    drag={id:ev.pointerId,x:p.x,y:p.y,moved:Arcade.dist(p,player)<40};
  };
  on(canvas,'pointermove',ev=>{
    if(!active()||drag?.id!==ev.pointerId)return;
    if(Arcade.dist(e.pointer,drag)>6)drag.moved=true;
    if(drag.moved)place(e.pointer);
  });
  e.release=(_,ev)=>{
    if(drag?.id!==ev.pointerId)return;
    const r=canvas.getBoundingClientRect();
    if(ev.clientX>=r.left&&ev.clientX<=r.right&&ev.clientY>=r.top&&ev.clientY<=r.bottom){
      place({x:900*(ev.clientX-r.left)/r.width,y:600*(ev.clientY-r.top)/r.height});
    }
    drag=null;
  };
  function feedback(tile,correct){
    audio.notes(correct?[523,659]:[330,247],.1);
    flash={x:tile.x,y:tile.y,at:e.elapsed,correct};
    feedbackUntil=e.elapsed+.7;
  }
  e.update=dt=>{
    if(!active())return;
    const move=(a,b)=>((e.keys.has(a)?1:0)-(e.keys.has(b)?1:0))*240*dt;
    place({x:player.x+move('ArrowRight','ArrowLeft'),y:player.y+move('ArrowDown','ArrowUp')});
    const activePull=pulling();
    pull.classList.toggle('engaged',activePull);
    for(const tile of letters){
      tile.cool=Math.max(0,tile.cool-dt);
      const d=Arcade.dist(tile,player);
      if(activePull&&d<180){
        tile.vx+=(player.x-tile.x)/(d||1)*400*dt;
        tile.vy+=(player.y-tile.y)/(d||1)*400*dt;
      }
      tile.x+=tile.vx*dt;tile.y+=tile.vy*dt;
      tile.vx*=Math.pow(.7,dt);tile.vy*=Math.pow(.7,dt);
      if(tile.x<25||tile.x>875){tile.vx*=-.8;tile.x=Arcade.clamp(tile.x,25,875)}
      if(tile.y<70||tile.y>575){tile.vy*=-.8;tile.y=Arcade.clamp(tile.y,70,575)}
      if(d>=32||tile.cool)continue;
      const correct=tile.ch===e.target.en[index];
      feedback(tile,correct);
      if(correct){
        tile.remove=true;index++;e.score+=30;
        if(index===e.target.en.length){
          completed++;
          if(completed===queue.length){resetInput();e.end(true,'磁力拼词完成！');return}
          setup();break;
        }
        prompt();
      }else{
        tile.vx=(tile.x-player.x)*12;tile.vy=(tile.y-player.y)*12;
        tile.cool=1;e.score=Math.max(0,e.score-5);
      }
    }
    letters=letters.filter(tile=>!tile.remove);hud();
    if(e.elapsed>=90){resetInput();e.end(false,'磁吸时间结束')}
  };
  function sprite(n,x,y,r){
    const h=r*aspect;
    if(!lite()){
      ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);
      ctx.fillStyle='#01182857';ctx.beginPath();
      ctx.ellipse(0,r*.78,r*.78,r*.23,0,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    if(sheet.naturalWidth){
      ctx.drawImage(sheet,n%3*256,Math.floor(n/3)*256,256,256,x-r,y-h,r*2,h*2);
    }else{
      ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);
      if(n<3)e.circle(0,0,r*.9,'#ffeac1');
      else{
        ctx.strokeStyle='#79f8f2';ctx.lineWidth=16;ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(-25,-23);ctx.arc(0,0,25,Math.PI,0,true);ctx.lineTo(25,-23);ctx.stroke();
      }
      ctx.restore();
    }
  }
  function field(){
    const {x,y}=player;
    ctx.save();ctx.translate(x,y);
    const t=lite()?0:(e.elapsed*1.3)%1;
    for(const r of [180,130-t*30,78-t*30]){
      ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);
      ctx.fillStyle='#51f4ed14';ctx.fill();
      ctx.strokeStyle=r===180?'#79fffac9':'#76ebe885';
      ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
  }
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(density,0,0,density,0,0);ctx.clearRect(0,0,900,600);
    const engaged=pulling();
    if(engaged)field();
    else {
      ctx.save();ctx.translate(player.x,player.y);
      ctx.beginPath();ctx.arc(0,0,180,0,2*Math.PI);
      ctx.strokeStyle='#a2f8ff66';ctx.setLineDash([3,11]);ctx.lineWidth=2;ctx.stroke();
      ctx.setLineDash([]);
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.arc(0,0,60,.33,1.24);
        ctx.lineWidth=3;ctx.strokeStyle='#b7ffffaa';ctx.stroke();ctx.rotate(Math.PI/2);
      }
      ctx.restore();
    }
    sprite(engaged?4:3,player.x,player.y,radius*1.58);
    for(const tile of letters){
      const x=Arcade.clamp(tile.x,radius,900-radius);
      const y=Math.min(tile.y,600-radius*aspect);
      sprite(tile.skin,x,y,radius*1.12);
      ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);
      if(tile.cool){
        ctx.strokeStyle='#ff977d';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.stroke();
      }
      ctx.fillStyle='#102136';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='800 '+Math.round(radius*1.31)+'px system-ui';
      ctx.fillText(tile.ch,0,-radius*.06);
      ctx.restore();
    }
    if(flash&&feedbackUntil>e.elapsed){
      const t=(e.elapsed-flash.at)/.7;
      const x=Arcade.clamp(flash.x,63,837),y=Arcade.clamp(flash.y-45*aspect-(lite()?0:t*45),32,550);
      ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);
      e.rect(-52,-24,104,48,flash.correct?'#176355':'#813347',18);
      e.text(flash.correct?'+30':'错字',0,11,31,'#fffbd8');ctx.restore();
    }
    ctx.restore();
  };
  e.state={player,get letters(){return letters},get index(){return index},get completed(){return completed},get pulling(){return pulling()}};
  setup();
});
