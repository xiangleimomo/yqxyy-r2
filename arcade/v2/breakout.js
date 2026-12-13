// G17 · Ruins of Luma. The campaign still decides the wave and stage limit.
Arcade.register('G17',()=>{
  'use strict';
  const e=Arcade.start('G17','点按发球，左右拖动或用方向键接球，空格也能发球。接住加宽或减速，清空本盘。砖块与词卡一一对应，双纹砖需碰两次。');
  const ui=ArcadeKit.letterConsole(e,'发球',launch);
  const {canvas,ctx,density,lite,audio}=ui;
  const sheet=new Image();sheet.src='assets/v2/breakout-atlas.webp';
  const palette=['#8ff3b0','#8fe8ff','#ffcf77','#ffb5ca','#cfb5ff'];
  const paddle={x:450,w:120},ball={x:450,y:520,vx:150,vy:-280,stuck:true};
  let bricks=[],drops=[],remaining=50,notice=null,selected=-1,dirty=true,aspect=1,compact=false;
  const texture=document.createElement('canvas');
  texture.width=canvas.width;texture.height=canvas.height;
  const paint=texture.getContext('2d');
  const observer=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    compact=width<760;aspect=width/(1.5*height);dirty=true;
  });
  observer.observe(canvas);round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  sheet.onload=()=>{dirty=true};
  canvas.setAttribute('aria-label','左右移动接球，空格或点按发球。点读上方词卡，编号对应砖块。');
  const mission=canvas.closest('.stage').querySelector('#mission');
  const choices=e.pool.map((word,i)=>{
    const button=document.createElement('button'),number=document.createElement('b'),text=document.createElement('span');
    button.type='button';button.style.setProperty('--gem',palette[i%5]);
    number.textContent=i+1;text.textContent=word.en;button.append(number,text);
    button.setAttribute('aria-label',(i+1)+' '+word.en+' '+word.zh+'，听发音');
    on(button,'click',()=>{select(i);ui.term.click()});
    on(button,'pointerenter',ev=>{if(ev.pointerType==='mouse')select(i)});
    return button;
  });
  mission.replaceChildren(...choices);
  function select(i){
    if(i===selected)return;
    if(selected>=0)choices[selected].classList.remove('current');
    selected=i;e.target=e.pool[i];choices[i].classList.add('current');
    ui.term.textContent=(i+1)+' · '+e.target.en+' · '+e.target.zh;
    ui.term.setAttribute('aria-label','点读 '+e.target.en+' '+e.target.zh);
  }
  function hud(){e.hud('第 '+e.level+' 关 · 生命 '+e.lives+' · 余 '+remaining)}
  function ready(){
    ball.x=paddle.x;ball.y=520;ball.stuck=true;
    ui.pull.textContent='发球';ui.pull.setAttribute('aria-disabled','false');
  }
  function setup(){
    remaining=50;drops=[];dirty=true;
    bricks=Array.from({length:50},(_,i)=>({
      x:65+i%10*77,y:70+Math.floor(i/10)*38,w:70,h:30,hp:e.level>1&&i<10?2:1,
      term:i%e.pool.length,word:e.pool[i%e.pool.length]
    }));
    ready();select(0);hud();
  }
  function launch(){
    if(!ui.active()||!ball.stuck)return;
    ball.stuck=false;ball.vx=150;ball.vy=-280-e.level*20;
    ui.pull.textContent='进行中';ui.pull.setAttribute('aria-disabled','true');
    audio.notes([392,523],.09);notice=null;
  }
  function move(x){
    paddle.x=Arcade.clamp(x,paddle.w/2,900-paddle.w/2);
    if(ball.stuck)ball.x=paddle.x;
  }
  on(canvas,'pointermove',ev=>{
    if(!ui.active())return;
    const p=e.pointer;
    if(ev.pointerType==='mouse'||ui.drag?.id===ev.pointerId)move(p.x);
    if(ev.pointerType==='mouse'){
      const tile=bricks.find(b=>b.hp&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);
      if(tile)select(tile.term);
    }
  });
  // The host captures the pointer. A cancel, pause, blur or late lift cannot
  // trigger launch; dragging the paddle before serving can start a fresh ball.
  const press=e.tap;
  let mayLaunch=false;
  e.tap=(p,ev)=>{
    if(!ev){launch();return}
    if(ui.drag)return;
    press(p,ev);mayLaunch=ball.stuck;
  };
  e.release=(_,ev)=>{
    if(ui.drag?.id!==ev.pointerId)return;
    const r=canvas.getBoundingClientRect();
    if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)return;
    move((ev.clientX-r.left)*900/r.width);
    if(mayLaunch)launch();
  };
  function message(text){notice={text,until:e.elapsed+.85}}
  function strike(b,oldY){
    b.hp--;e.score+=20;dirty=true;select(b.term);audio.notes([523+b.term*65],.08);
    if(oldY<b.y||oldY>b.y+b.h)ball.vy*=-1;else ball.vx*=-1;
    if(!b.hp){
      remaining--;
      if(Math.random()<.2)drops.push({x:b.x+b.w/2,y:b.y,type:Math.random()<.5?'wide':'slow'});
    }
    hud();
  }
  e.update=dt=>{
    if(!ui.active())return;
    move(paddle.x+((e.keys.has('ArrowRight')?1:0)-(e.keys.has('ArrowLeft')?1:0))*450*dt);
    if(e.pressed.has(' '))launch();
    if(!ball.stuck){
      const oldY=ball.y;
      ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
      if(ball.x<10||ball.x>890){ball.vx*=-1;ball.x=Arcade.clamp(ball.x,10,890)}
      if(ball.y<10){ball.vy=Math.abs(ball.vy);ball.y=10}
      if(ball.vy>0&&oldY<=523&&ball.y>=523&&Math.abs(ball.x-paddle.x)<paddle.w/2+10){
        const a=(ball.x-paddle.x)/(paddle.w/2)*1.05,speed=Math.min(450,Math.hypot(ball.vx,ball.vy)+10);
        ball.vx=Math.sin(a)*speed;ball.vy=-Math.cos(a)*speed;ball.y=522;
        audio.notes([330],.07);
      }
      for(const b of bricks){
        if(b.hp>0&&ball.x>b.x-8&&ball.x<b.x+b.w+8&&ball.y>b.y-8&&ball.y<b.y+b.h+8){
          strike(b,oldY);break;
        }
      }
      if(ball.y>620){
        const lives=e.lives;e.hit();
        if(!e.running)return;
        if(lives!==e.lives)audio.notes([262,196]);
        paddle.w=120;ready();hud();
      }
      if(!remaining){
        if(e.level>=e.stageLimit){ui.resetInput();e.end(true,'本盘砖墙全部清空！');return}
        e.level++;setup();
      }
    }
    for(const d of drops){
      d.y+=130*dt;
      if(d.y>520&&Math.abs(d.x-paddle.x)<paddle.w/2){
        if(d.type==='wide'){paddle.w=190;message('挡板加宽')}
        else{ball.vx*=.8;ball.vy*=.8;message('球速降低')}
        audio.notes([523,659,784],.09);d.remove=true;
      }
    }
    drops=drops.filter(d=>d.y<610&&!d.remove);
  };
  function wall(){
    dirty=false;e.labels.length=0;
    paint.setTransform(density,0,0,density,0,0);paint.clearRect(0,0,900,600);
    for(const b of bricks){
      if(!b.hp)continue;
      const skin=b.term%5,cx=b.x+35,cy=b.y+15;
      if(sheet.naturalWidth){
        const sx=skin%3*256,sy=skin<3?81:256+70;
        paint.drawImage(sheet,sx,sy,256,114,b.x-2,b.y-1,74,33);
      }else{
        paint.fillStyle=palette[skin];paint.fillRect(b.x,b.y,70,30);
      }
      if(b.hp>1){
        paint.fillStyle='#573e1d';
        for(const x of [b.x+6,b.x+60])paint.fillRect(x,b.y+4,4,22);
      }
      const text=b.word.en;
      paint.textAlign='center';paint.textBaseline='middle';paint.fillStyle='#0e1f28';
      paint.font='800 15px system-ui';
      if(compact||paint.measureText(text).width>(b.hp===2?44:62)){
        paint.save();paint.translate(cx,cy);
        paint.scale(1,Math.min(1,Math.max(.56,aspect*1.15)));
        paint.font='800 30px system-ui';paint.fillText(String(b.term+1),0,0);paint.restore();
      }else paint.fillText(text,cx,cy);
      e.labels.push({word:b.word,text,x:cx,y:cy});
    }
  }
  function platform(){
    const x=paddle.x-paddle.w/2,w=paddle.w;
    const metal=ctx.createLinearGradient(0,530,0,557);
    metal.addColorStop(0,'#fff0aa');metal.addColorStop(.3,'#ffdc75');
    metal.addColorStop(.55,'#b76a2c');metal.addColorStop(1,'#5e321b');
    e.rect(x-3,530,w+6,29,'#142e26',11);e.rect(x,531,w,25,metal,10);
    e.rect(x+12,536,w-24,14,'#103e36',6);
    e.rect(x+15,537,w-30,8,'#6effda',4);
    e.circle(x+7,543,3,'#fff7d1');e.circle(x+w-7,543,3,'#fff7d1');
  }
  function pearl(){
    const r=compact?18:14;
    if(!lite()&&!ball.stuck){
      for(let i=1;i<5;i++)e.circle(ball.x-ball.vx*i*.022,ball.y-ball.vy*i*.022,r*(5-i)*.16,'#faffdf73');
    }
    if(sheet.naturalWidth)ctx.drawImage(sheet,536,280,208,208,ball.x-r,ball.y-r*aspect,2*r,2*r*aspect);
    else e.circle(ball.x,ball.y,12,'#fffbea');
  }
  e.shouldDraw=()=>ui.active();
  e.draw=()=>{
    if(dirty)wall();
    ctx.save();ctx.setTransform(density,0,0,density,0,0);ctx.clearRect(0,0,900,600);
    ctx.drawImage(texture,0,0,900,600);
    for(const d of drops){
      const wide=d.type==='wide',x=Arcade.clamp(d.x,50,850);
      ctx.save();ctx.translate(x,d.y);ctx.scale(1,aspect);
      e.rect(-45,-22,90,44,wide?'#a1f6d9':'#ffe0a0',16);
      e.text(wide?'加宽':'减速',0,10,28,'#163634');ctx.restore();
    }
    platform();pearl();
    if(ball.stuck||notice?.until>e.elapsed){
      ctx.save();ctx.translate(450,ball.stuck?416:32);ctx.scale(1,aspect);
      e.rect(-116,-24,232,48,'#0c271fe6',16);
      e.text(ball.stuck?'点按发球':notice.text,0,10,29,'#fff5cc');ctx.restore();
    }
    ctx.restore();
  };
  e.state={paddle,ball,get bricks(){return bricks},get drops(){return drops},get dragging(){return !!ui.drag}};
  setup();
});
