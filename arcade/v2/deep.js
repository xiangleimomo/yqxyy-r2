// G18 · Pearl Lagoon. All progress and settlement stay with the host.
Arcade.register('G18',()=>{
  'use strict';
  const e=Arcade.start('G18','按顺序收集金色字母，避开水母。氧气槽耗尽扣一条生命。拼完后回顶部交词加 200 分。拖动或用方向键移动，按住空格快速上浮。');
  const ui=ArcadeKit.letterConsole(e,'上浮');
  const {canvas,ctx,density,audio,lite}=ui;
  canvas.setAttribute('aria-label','方向键或拖动移动，空格上浮。按顺序收集字母。');
  const sheet=new Image();
  sheet.src='assets/v2/deep-atlas.webp';
  const player={x:450,y:55,vx:0,vy:0};
  let index=0,completed=0,letters=[],hazards=[],lastHud='',notice=null,ready=false,oxygen=100,flip=false;
  let aspect=1,radius=26;
  const observer=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    aspect=width/(height*1.5);radius=Arcade.clamp(12*900/width,26,34);
  });
  observer.observe(canvas);round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  const preview=canvas.closest('.stage').querySelector('.flux-preview');
  const meter=document.createElement('meter');
  meter.min=0;meter.max=100;meter.low=25;meter.high=55;meter.optimum=100;
  meter.setAttribute('aria-label','游戏氧气槽');meter.className='lagoon-meter';
  const gauge=document.createElement('div'),reading=document.createElement('span');
  gauge.className='lagoon-gauge';gauge.append(meter,reading);preview.after(gauge);
  function hud(){
    const shown=Math.max(0,Math.ceil(oxygen));
    if(meter.value!==shown){
      meter.value=shown;reading.textContent='氧气 '+shown;
      gauge.classList.toggle('low',shown<=25);
    }
    const text=completed+'/'+e.pool.length+' 词 · 生命 '+e.lives;
    if(lastHud!==text+':'+e.score){e.hud(text);lastHud=text+':'+e.score}
  }
  function position(jelly){
    let best=-1,choice;
    for(let attempt=0;attempt<42;attempt++){
      const p=jelly?{x:Arcade.rand(50,850),y:Arcade.rand(180,550)}:
        {x:Arcade.rand(60,840),y:Arcade.rand(170,540)};
      let clearance=Arcade.dist(p,player)-(jelly?68:25);
      for(const tile of letters)clearance=Math.min(clearance,Arcade.dist(tile,p));
      for(const h of hazards)clearance=Math.min(clearance,Arcade.dist(h,p));
      if(clearance>best){best=clearance;choice=p}
      if(best>=82)break;
    }
    return choice;
  }
  function setup(){
    index=0;ready=false;letters=[];hazards=[];
    for(const ch of e.target.en+'xyz')letters.push({...position(false),ch});
    for(let i=0;i<5;i++)hazards.push({...position(true),vx:Arcade.rand(-55,55),vy:Arcade.rand(-30,30),r:23});
    preview.classList.remove('returning');ui.prompt(index);hud();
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
    if(ui.held())player.vy-=500*dt;
    player.vx=Arcade.clamp(player.vx,-230,230);player.vy=Arcade.clamp(player.vy,-230,230);
    player.x=Arcade.clamp(player.x+player.vx*dt,25,875);
    player.y=Arcade.clamp(player.y+player.vy*dt,45,565);
    player.vx*=Math.pow(.35,dt);player.vy*=Math.pow(.35,dt);
    if(Math.abs(player.vx)>5)flip=player.vx<0;
    if(player.y<85){
      oxygen=Math.min(100,oxygen+60*dt);
      if(ready){
        completed++;e.score+=200;
        if(completed===e.pool.length){ui.resetInput();e.end(true,'深海任务完成！');return}
        note('交付 +200','#ffe8ae');audio.notes([523,659,784]);
        e.nextWord();setup();
      }
    }else oxygen-=4*dt;
    if(oxygen<=0){
      e.hit();oxygen=100;player.y=55;player.vy=0;
      if(!e.running){ui.resetInput();return}
      note('氧气用完','#ffae99');audio.notes([330,196]);
    }
    for(const h of hazards){
      h.x+=h.vx*dt;h.y+=h.vy*dt;
      if(h.x<25||h.x>875)h.vx*=-1;
      if(h.y<120||h.y>570)h.vy*=-1;
      if(Arcade.dist(h,player)<h.r+16&&!e.invincible){
        note('生命 −1','#ffac9a');audio.notes([330,196]);e.hit();
        if(!e.running){ui.resetInput();return}
      }
    }
    if(ready){hud();return}
    const next=e.target.en[index];
    const tile=letters.find(l=>l.ch===next&&Arcade.dist(l,player)<32);
    if(tile){
      letters.splice(letters.indexOf(tile),1);index++;e.score+=40;
      note(tile.ch+'  +40','#ffda83');audio.notes([523,784],.1);
      if(index===e.target.en.length){
        ready=true;ui.prompt(index);preview.textContent='上浮交付';preview.classList.add('returning');
        audio.notes([523,659],.13);
      }else ui.prompt(index);
    }else if((!notice||e.elapsed-notice.time>.9)&&letters.some(l=>Arcade.dist(l,player)<32)){
      note('先找 '+next,'#d1f7ff');
    }
    hud();
  };
  function sprite(n,x,y,size,reverse=false){
    ctx.save();ctx.translate(x,y);ctx.scale(reverse?-1:1,aspect);
    if(sheet.naturalWidth){
      ctx.drawImage(sheet,n%3*256,Math.floor(n/3)*256,256,256,-size/2,-size/2,size,size);
    }else{
      e.circle(0,0,size*.41,n<3?'#f6aa35':n===3?'#e591fd':n===4?'#ccfafc':'#fff296');
    }
    ctx.restore();
  }
  function ocean(reduced){
    ctx.fillStyle=ready?'#91ffcf66':'#80ffef40';ctx.fillRect(0,0,900,85);
    ctx.lineWidth=4;ctx.strokeStyle=ready?'#e0ffbe':'#b9f9ff';ctx.beginPath();
    for(let x=0;x<=900;x+=10)ctx.lineTo(x,85+(reduced?0:2*Math.sin(x*.05+e.elapsed*2)));
    ctx.stroke();
    if(!reduced){
      ctx.lineWidth=1.6;ctx.strokeStyle='#d1fbff66';ctx.beginPath();
      for(let i=0;i<20;i++){
        const x=25+i*43+Math.sin(e.elapsed+i)*9;
        const y=598-((i*77+e.elapsed*(12+i%4*7))%503);
        const r=2+i%5;
        ctx.moveTo(x+r,y);ctx.ellipse(x,y,r,r*aspect,0,0,Math.PI*2);
      }
      ctx.stroke();
    }
    const x=player.x<240?770:130;
    ctx.save();ctx.translate(x,42);ctx.scale(1,aspect);
    e.rect(-105,-25,210,50,'#092941d9',18);
    e.text(ready?'交付区 +200':'水面补给',0,11,32,'#e4fff8');ctx.restore();
  }
  e.shouldDraw=()=>ui.active();
  e.draw=()=>{
    const reduced=lite(),p=player;
    ctx.save();ctx.setTransform(density,0,0,density,0,0);ctx.clearRect(0,0,900,600);
    ocean(reduced);
    hazards.forEach((h,i)=>sprite(3,h.x,h.y,72+(reduced?0:3*Math.sin(e.elapsed*3+i))));
    if(!ready)for(const tile of letters){
      const lit=tile.ch===e.target.en[index];
      sprite(lit?5:4,tile.x,tile.y,radius*2.36);
      ctx.save();ctx.translate(tile.x,tile.y);ctx.scale(1,aspect);
      if(lit){
        ctx.strokeStyle='#ffe6a4';ctx.lineWidth=3;ctx.beginPath();
        ctx.arc(0,0,radius+6+(reduced?0:Math.sin(e.elapsed*4)*2),0,Math.PI*2);ctx.stroke();
      }
      ctx.font='800 '+Math.round(radius*1.22)+'px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#102445';
      ctx.fillText(tile.ch,0,-radius*.06);ctx.restore();
    }
    if(ready||e.invincible>0){
      ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,aspect);ctx.lineWidth=4;
      ctx.strokeStyle=e.invincible>0?'#ffaf9a':'#adffcc';
      ctx.beginPath();ctx.arc(0,0,44,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    sprite(completed%3,p.x,p.y,90,flip);
    if(notice&&e.elapsed-notice.time<.72){
      const x=Arcade.clamp(p.x,98,802),y=p.y>165?p.y-73*aspect:p.y+73*aspect;
      ctx.save();ctx.translate(x,y);ctx.scale(1,aspect);
      e.rect(-95,-24,190,48,'#0b1839ed',15);
      e.text(notice.text,0,11,32,notice.color);ctx.restore();
    }
    ctx.restore();
  };
  e.state={player,get letters(){return letters},get hazards(){return hazards},get index(){return index},
    get completed(){return completed},get rising(){return ui.held()},get dragging(){return !!ui.drag},
    get oxygen(){return oxygen},get ready(){return ready}};
  setup();
});
