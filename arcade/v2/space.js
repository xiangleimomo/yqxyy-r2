// G16 · Orbital Post. All progress and settlement stay with the host.
Arcade.register('G16',()=>{
  'use strict';
  const e=Arcade.start('G16','拖动或用方向键移动，按住刹车或空格减速。按顺序收集金色字母，避开小行星。穿过边缘会从另一边出现。');
  const ui=ArcadeKit.letterConsole(e,'刹车');
  const {canvas,ctx,density,audio,lite}=ui;
  canvas.setAttribute('aria-label','方向键或拖动移动，空格刹车。按顺序收集字母。');
  const sheet=new Image();
  sheet.src='assets/v2/space-atlas.webp';
  const player={x:450,y:300,vx:0,vy:0},queue=[e.target,...ArcadeRules.shuffle(e.pool.slice(1))];
  let index=0,completed=0,letters=[],hazards=[],lastHud='',notice=null,brake=false;
  let aspect=1,radius=26;
  const observer=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    aspect=width/(height*1.5);radius=Arcade.clamp(12*900/width,26,34);
  });
  observer.observe(canvas);round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function hud(){
    const text=completed+'/'+queue.length+' 词 · 生命 '+e.lives;
    if(lastHud!==text+':'+e.score){e.hud(text);lastHud=text+':'+e.score}
  }
  function position(rock){
    let best=-1,choice;
    for(let attempt=0;attempt<42;attempt++){
      const p=rock?{x:Arcade.rand(50,850),y:Arcade.rand(180,550)}:
        {x:Arcade.rand(60,840),y:Arcade.rand(80,540)};
      let clearance=Arcade.dist(p,player)-(rock?68:25);
      for(const tile of letters)clearance=Math.min(clearance,Arcade.dist(tile,p));
      for(const h of hazards)clearance=Math.min(clearance,Arcade.dist(h,p));
      if(clearance>best){best=clearance;choice=p}
      if(best>=82)break;
    }
    return choice;
  }
  function setup(){
    index=0;e.target=queue[completed];letters=[];hazards=[];
    for(const ch of e.target.en+'xyz')letters.push({...position(false),ch});
    for(let i=0;i<7;i++)hazards.push({...position(true),vx:Arcade.rand(-55,55),vy:Arcade.rand(-30,30),r:28});
    ui.prompt(index);hud();
  }
  function note(text,color){
    notice={text,color,time:e.elapsed};
  }
  e.update=dt=>{
    if(!ui.active())return;
    const pointer=ui.drag;
    if(pointer?.fresh){
      player.vx=(pointer.x-player.x)*2;player.vy=(pointer.y-player.y)*2;pointer.fresh=false;
    }
    const move=(a,b)=>((e.keys.has(a)?1:0)-(e.keys.has(b)?1:0))*290*dt;
    player.vx+=move('ArrowRight','ArrowLeft');player.vy+=move('ArrowDown','ArrowUp');
    brake=ui.held();
    if(brake){player.vx*=.86;player.vy*=.86}
    player.vx=Arcade.clamp(player.vx,-230,230);player.vy=Arcade.clamp(player.vy,-230,230);
    player.x=(player.x+player.vx*dt+900)%900;player.y=(player.y+player.vy*dt+600)%600;
    player.vx*=Math.pow(.8,dt);player.vy*=Math.pow(.8,dt);
    for(const h of hazards){
      h.x+=h.vx*dt;h.y+=h.vy*dt;
      if(h.x<25||h.x>875)h.vx*=-1;
      if(h.y<120||h.y>570)h.vy*=-1;
      if(Arcade.dist(h,player)<h.r+16&&!e.invincible){
        note('生命 −1','#ffac9a');audio.notes([330,196]);e.hit();
        if(!e.running){ui.resetInput();return}
      }
    }
    const next=e.target.en[index];
    const tile=letters.find(l=>l.ch===next&&Arcade.dist(l,player)<32);
    if(tile){
      letters.splice(letters.indexOf(tile),1);index++;e.score+=40;
      note(tile.ch+'  +40','#ffda83');audio.notes([523,784],.1);
      if(index===e.target.en.length){
        completed++;
        if(completed===queue.length){ui.resetInput();e.end(true,'星际任务完成！');return}
        setup();
      }else ui.prompt(index);
    }else if((!notice||e.elapsed-notice.time>.9)&&letters.some(l=>Arcade.dist(l,player)<32)){
      note('先找 '+next,'#d1f7ff');
    }
    hud();
  };
  // Two cached glass tokens. Only their live English glyphs change.
  function token(gold){
    const tile=document.createElement('canvas');
    tile.width=tile.height=96;const pen=tile.getContext('2d');
    const shine=pen.createRadialGradient(32,20,1,48,48,46);
    const stops=gold?['#fffde8','#ffdb79','#ec9524','#ffefaa']:['#f0fdff','#afe3ff','#6092d4','#dcfcff'];
    [0,.55,.88,1].forEach((t,i)=>shine.addColorStop(t,stops[i]));
    pen.fillStyle=shine;pen.beginPath();pen.arc(48,48,45,0,Math.PI*2);pen.fill();
    pen.strokeStyle=gold?'#ffe889':'#a4f0ff';pen.lineWidth=3;pen.stroke();
    pen.strokeStyle='#fffefaad';pen.beginPath();pen.arc(48,48,36,3.9,5);pen.stroke();
    return tile;
  }
  const glass=token(false),gold=token(true);
  function sprite(n,x,y,size,angle){
    ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);ctx.rotate(angle);
    if(sheet.naturalWidth)ctx.drawImage(sheet,n%3*256,Math.floor(n/3)*256,256,256,-size/2,-size/2,size,size);
    else e.circle(0,0,size*.38,n<3?'#8df8ff':'#958399');
    ctx.restore();
  }
  function stars(reduced){
    for(let i=0;i<(reduced?20:52);i++){
      const z=i%3+1,offset=reduced?0:e.elapsed*z*3;
      e.circle((i*149+offset*.37)%900,(i*73+offset)%600,.65*z,z>2?'#fff4e1cb':'#9bd9ff97');
    }
  }
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    const reduced=lite(),p=player;
    ctx.save();ctx.setTransform(density,0,0,density,0,0);ctx.clearRect(0,0,900,600);
    stars(reduced);
    hazards.forEach((h,i)=>sprite(3+i%3,h.x,h.y,74,reduced?0:i+e.elapsed*.18));
    for(const l of letters){
      const lit=l.ch===e.target.en[index];
      ctx.save();ctx.translate(l.x,l.y);ctx.scale(1,aspect);
      if(lit){
        ctx.strokeStyle='#ffe494';ctx.lineWidth=2.5;ctx.beginPath();
        ctx.arc(0,0,radius+6+(reduced?0:Math.sin(e.elapsed*4)*2),0,2*Math.PI);ctx.stroke();
      }
      ctx.drawImage(lit?gold:glass,-radius,-radius,radius*2,radius*2);
      ctx.font='800 '+Math.round(radius*1.26)+'px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#101d45';
      ctx.fillText(l.ch,0,-radius*.055);ctx.restore();
    }
    if(brake||e.invincible>0){
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,aspect);ctx.lineWidth=4;
      ctx.strokeStyle=e.invincible>0?'#ffaf9a':'#7ff8ff';ctx.beginPath();ctx.arc(0,0,45,0,2*Math.PI);ctx.stroke();ctx.restore();
    }
    const angle=Math.hypot(p.vx,p.vy)>3?Math.atan2(p.vx,-p.vy):0;
    sprite(completed%3,p.x,p.y,84,angle);
    if(notice&&e.elapsed-notice.time<.75){
      const x=Arcade.clamp(p.x,85,815),y=p.y>95?p.y-76*aspect:p.y+76*aspect;
      ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);
      e.rect(-81,-24,162,48,'#0c1033ed',18);e.text(notice.text,0,11,32,notice.color);ctx.restore();
    }
    ctx.restore();
  };
  e.state={player,get letters(){return letters},get hazards(){return hazards},get index(){return index},
    get completed(){return completed},get braking(){return ui.held()},get dragging(){return !!ui.drag}};
  setup();
});
