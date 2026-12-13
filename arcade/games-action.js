Arcade.register('G22',()=>{
  'use strict';
  const e=Arcade.start('G22','拖动下半场的青色球拍，或用方向键移动。球拍速度影响反弹。守住下方球门，先得 7 分获胜。轻点场地或按空格发球，每次得分换词。',[{key:' ',label:'发球'}]);
  const {canvas,ctx}=e,host=round,signal=host.abort.signal;
  const stage=canvas.closest('.stage'),find=s=>stage.querySelector(s),audio=ArcadeKit.sound(signal);
  ArcadeKit.quality(stage,signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const live=()=>round===host&&!host.done&&e.running&&!e.paused;
  const player={x:450,y:480,vx:0,vy:0},ai={x:450,y:100,vx:0,vy:0},puck={x:450,y:300,vx:0,vy:0};
  const left=110,right=790,top=30,bottom=570,clamp=Arcade.clamp;
  let you=0,cpu=0,serve=true,drag=null,dirty=true,flash=null,lastSound=-1;
  // Preserve the 900 x 600 rules, cropping just the unused side gutters.
  const crop=90,width=900-2*crop,density=lite()?1:2;
  canvas.width=width*density;canvas.height=600*density;
  canvas.setAttribute('aria-label','拖动下方青色球拍或按方向键移动，空格发球，P 暂停');
  const word=document.createElement('button'),status=document.createElement('span'),sound=document.createElement('button');
  word.className='rink-word';status.className='rink-status';status.setAttribute('role','status');
  find('#mission').append(word,status);find('#arcade-pause').after(sound);
  const serveButton=find('[data-key=" "]');
  function hud(note){
    word.textContent=e.target.en+' · '+e.target.zh;
    word.setAttribute('aria-label','听发音：'+word.textContent);
    status.textContent=note;
    e.hud('你 '+you+' : '+cpu+' 对手 · 先得 7 分');
    serveButton.textContent=serve?'发球':'回合中';
    serveButton.setAttribute('aria-disabled',String(!serve));
    dirty=true;
  }
  function label(){sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled))}
  on(sound,'click',()=>{audio.toggle();label()});label();
  on(word,'click',()=>{
    if(!audio.enabled){status.textContent='声音已关';return}
    audio.pronounce(e.target.en,()=>{status.textContent='暂无本地英语发音'});
  });
  function start(){
    if(!live()||!serve)return;
    Object.assign(puck,{x:450,y:300,vx:Arcade.rand(-100,100),vy:180});
    serve=false;flash=null;hud('守住下方青色球门');audio.notes([440,660],.1);
  }
  function cancel(){
    drag=null;e.pointer.down=false;player.vx=player.vy=0;e.keys.clear();e.pressed.clear();
  }
  on(window,'blur',cancel);
  on(find('#arcade-pause'),'click',cancel);
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')cancel()});
  on(document,'visibilitychange',()=>{if(document.hidden&&live())find('#arcade-pause').click()});
  stage.addEventListener('touchcancel',cancel,{capture:true,passive:true,signal});
  for(const b of stage.querySelectorAll('[data-key]')){
    const k=b.dataset.key;
    on(b,'pointercancel',cancel);
    on(b,'lostpointercapture',()=>e.keys.delete(k));
    on(b,'pointerdown',ev=>{if(!live()||!ev.isPrimary){e.keys.delete(k);e.pressed.delete(k)}});
    on(b,'click',ev=>{
      if(!live()||ev.detail)return;
      if(k===' ')start();
      else {e.pressed.add(k);canvas.focus({preventScroll:true})}
    });
  }
  function point(p){return {x:clamp(crop+width*p.x/900,left+30,right-30),y:clamp(p.y,335,bottom-30)}}
  e.tap=(p,ev)=>{
    if(!ev.isPrimary||ev.button!==0||drag!==null)return;
    drag=ev.pointerId;start();Object.assign(player,point(p),{vx:0,vy:0});dirty=true;
  };
  // Read only this pointer: another finger on a control cannot take over the paddle.
  on(canvas,'pointermove',ev=>{
    if(!live()||drag!==ev.pointerId)return;
    const p=point(e.pointer);
    player.vx=clamp((p.x-player.x)*8,-700,700);player.vy=clamp((p.y-player.y)*8,-700,700);
    Object.assign(player,p);dirty=true;
  });
  on(canvas,'pointerup',ev=>{if(ev.pointerId===drag)drag=null});
  for(const k of ['pointercancel','lostpointercapture'])on(canvas,k,ev=>{if(ev.pointerId===drag)cancel()});
  function chime(hz){
    if(e.elapsed-lastSound>.07){lastSound=e.elapsed;audio.notes([hz],.075)}
  }
  function collide(b){
    let dx=puck.x-b.x,dy=puck.y-b.y,d=Math.hypot(dx,dy);
    if(d>=45)return;
    // A fast tap can put both centers at the same point. Use the incoming
    // relative velocity instead of leaving the puck permanently inside.
    if(d<1e-6){
      dx=b.vx-puck.vx;dy=b.vy-puck.vy;d=Math.hypot(dx,dy);
      if(d<1e-6){dx=0;dy=b===player?-1:1;d=1}
    }
    const nx=dx/d,ny=dy/d;
    puck.x=b.x+nx*46;puck.y=b.y+ny*46;
    const dot=(puck.vx-b.vx)*nx+(puck.vy-b.vy)*ny;
    if(dot<0){
      puck.vx-=2*dot*nx;puck.vy-=2*dot*ny;
      chime(b===player?600:375);
    }
    const speed=Math.hypot(puck.vx,puck.vy);
    if(speed>650){puck.vx*=650/speed;puck.vy*=650/speed}
    if(speed<1e-6){puck.vx=nx*120;puck.vy=ny*120}
    if(!lite())flash={x:puck.x,y:puck.y,at:e.elapsed};
  }
  // Rail clamping can push a puck back inside a paddle. Slide it along the
  // rail into free space instead of reflecting it forever in a gap < 15px.
  function unpin(b){
    const dx=puck.x-b.x,dy=puck.y-b.y;
    if(dx*dx+dy*dy>=45*45)return;
    const speed=Math.max(100,Math.hypot(puck.vx,puck.vy));
    if(puck.x===left+15||puck.x===right-15){
      const sign=b===player?-1:1;
      puck.y=b.y+sign*Math.sqrt(46*46-dx*dx);
      puck.vx=0;puck.vy=sign*speed;
    }else if(puck.y===top+15||puck.y===bottom-15){
      const sign=b.x<450?1:-1;
      puck.x=b.x+sign*Math.sqrt(46*46-dy*dy);
      puck.vx=sign*speed;puck.vy=0;
    }
  }
  function goal(mine){
    serve=true;
    if(mine){you++;e.score+=100;e.nextWord();audio.notes([494,659,831])}
    else {cpu++;audio.notes([392,294])}
    Object.assign(puck,{x:450,y:300,vx:0,vy:0});flash=null;
    hud(mine?'进球 +100 · 再发球':'对手进球 · 再发球');
    if(you===7||cpu===7){cancel();e.end(you===7,you===7?'7 分获胜！':'对手先得 7 分')}
  }
  function rails(){
    if(puck.x<left+15||puck.x>right-15){
      puck.vx=(puck.x<left+15?1:-1)*Math.abs(puck.vx);
      puck.x=clamp(puck.x,left+15,right-15);chime(740);
    }
    const open=puck.x>350&&puck.x<550;
    if(puck.y<top+15){
      if(open){goal(true);return}
      puck.vy=Math.abs(puck.vy);puck.y=top+15;chime(740);
    }
    if(puck.y>bottom-15){
      if(open){goal(false);return}
      puck.vy=-Math.abs(puck.vy);puck.y=bottom-15;chime(740);
    }
  }
  e.update=dt=>{
    if(!live())return;
    if(e.pressed.has(' '))start();
    const held=k=>e.keys.has(k)||e.pressed.has(k)?1:0;
    const vx=(held('ArrowRight')-held('ArrowLeft'))*400,vy=(held('ArrowDown')-held('ArrowUp'))*400;
    if(vx||vy){
      player.vx=vx;player.vy=vy;
      player.x=clamp(player.x+vx*dt,left+30,right-30);
      player.y=clamp(player.y+vy*dt,335,bottom-30);dirty=true;
    }
    ai.vx=clamp((puck.x-ai.x)*3,-260,260);
    ai.vy=clamp(((puck.y<280?puck.y-45:110)-ai.y)*3,-180,180);
    if(Math.abs(ai.vx)+Math.abs(ai.vy)>1)dirty=true;
    ai.x=clamp(ai.x+ai.vx*dt,left+30,right-30);ai.y=clamp(ai.y+ai.vy*dt,top+30,265);
    if(!serve){
      puck.x+=puck.vx*dt;puck.y+=puck.vy*dt;
      puck.vx*=Math.pow(.98,dt);puck.vy*=Math.pow(.98,dt);
      rails();
      if(!serve){collide(player);collide(ai);rails()}
      if(!serve){unpin(player);unpin(ai)}
    }
    player.vx*=.85;player.vy*=.85;
  };
  const sheet=new Image();
  sheet.onload=()=>{dirty=true};sheet.src='assets/v2/rink-atlas.webp';
  const teal='#53ffdf',amber='#ff9368';
  function disk(index,b,diameter){
    ctx.save();ctx.translate(b.x,b.y);
    if(!lite()){ctx.shadowColor='#001322a0';ctx.shadowBlur=9*density;ctx.shadowOffsetY=4*density}
    if(sheet.naturalWidth){
      ctx.drawImage(sheet,index*256,0,256,256,-diameter/2,-diameter/2,diameter,diameter);
    }else{
      const g=ctx.createRadialGradient(-5,-6,1,0,0,diameter/2);
      g.addColorStop(0,'white');g.addColorStop(.7,[teal,amber,'#ffe894'][index]);g.addColorStop(1,'#24355f');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,diameter*.44,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function paintCourt(){
    const layer=document.createElement('canvas');layer.width=canvas.width;layer.height=canvas.height;
    const c=layer.getContext('2d');c.scale(density,density);c.translate(-crop,0);
    function rectangle(x,y,w,h,r,color){
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    }
    function gradient(x,y,u,v,stops){
      const g=c.createLinearGradient(x,y,u,v);
      stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
    }
    function ring(x,y,r,color,lw){
      c.lineWidth=lw;c.strokeStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
    }
    rectangle(90,0,720,600,40,'#142445');
    rectangle(91,3,718,588,39,gradient(90,4,810,594,['#9eecff','#344673','#bcc9f5','#213c66','#a4faff']));
    rectangle(94,6,712,580,35,gradient(0,0,0,590,['#15254d','#5b8abb','#13214b']));
    rectangle(104,21,692,559,29,'#092346');
    rectangle(left,top,680,540,19,gradient(0,30,0,570,['#524667','#223d67','#113a5c','#12516c','#17676c']));
    c.save();c.beginPath();c.roundRect(left,top,680,540,19);c.clip();
    const sheen=gradient(100,0,810,500,['#ffffff03','#d1eeff22','#d6ecff05','#81dfff10','#ffffff00']);
    c.fillStyle=sheen;c.fillRect(left,top,680,540);
    for(let y=40;y<570;y+=16)for(let x=120;x<790;x+=16){c.fillStyle='#05213966';c.fillRect(x,y,2,2)}
    c.fillStyle='#d6fcff70';c.fillRect(left,299,680,2);
    ring(450,300,78,'#b6f7ff6e',3);ring(450,300,70,'#a3e3ea40',1.5);
    for(const [y,color] of [[top,amber],[bottom,teal]]){
      ring(450,y,116,color+'8f',4);ring(450,y,124,color+'47',1.5);
      for(const x of [227,673]){
        const cy=y===top?156:444;
        ring(x,cy,39,color+'38',2);ring(x,cy,6,color+'70',3);
      }
    }
    c.restore();
    c.lineWidth=3;c.strokeStyle='#d6fbffa3';c.beginPath();c.roundRect(left,top,680,540,19);c.stroke();
    for(const [y,color] of [[top,amber],[bottom,teal]]){
      c.shadowColor=color;c.shadowBlur=14*density;
      rectangle(350,y-6,200,12,6,color);rectangle(352,y-2,196,4,2,'#fffdeb');
      for(const x of [100,800])rectangle(x-2,y===top?63:343,4,196,2,color);
      c.shadowBlur=0;
    }
    return layer;
  }
  const layer=paintCourt();
  e.shouldDraw=()=>dirty||live()&&!serve;
  e.draw=()=>{
    dirty=false;ctx.save();ctx.drawImage(layer,0,0);ctx.scale(density,density);ctx.translate(-crop,0);
    if(flash&&!lite()){
      const t=(e.elapsed-flash.at)/.18;
      if(t>=1)flash=null;
      else{ctx.lineWidth=3;ctx.strokeStyle='rgba(222,255,250,'+(.65*(1-t))+')';ctx.beginPath();ctx.arc(flash.x,flash.y,18+26*t,0,Math.PI*2);ctx.stroke()}
    }
    disk(1,ai,70);disk(0,player,70);disk(2,puck,36);
    if(serve){
      ctx.textAlign='center';ctx.font='bold 26px system-ui';ctx.fillStyle='#e5ffff';
      ctx.fillText('点击发球',450,351);
    }
    ctx.restore();
  };
  hud('下方青拍 · 点词发音');
});
Arcade.register('G23',()=>{
 const e=Arcade.start('G23','左右移动，发射子弹消灭逐步下降的敌阵。掩体会被敌我子弹破坏；敌人越少移动越快。守住底线，清空 3 波敌阵获胜。',[{key:' ',label:'射击'}]);
 let x=450,shots=[],enemyShots=[],enemies=[],shields=[],dir=1,step=0,fire=0,enemyFire=0,ufo={x:-80,y:35};function setup(){enemies=Array.from({length:40},(_,i)=>({x:110+i%10*65,y:90+Math.floor(i/10)*45,word:e.pool[i%e.pool.length]}));shields=[];for(let k=0;k<4;k++)for(let r=0;r<3;r++)for(let c=0;c<7;c++)if(!(r===2&&c>1&&c<5))shields.push({x:150+k*180+c*12,y:440+r*12});dir=1;shots=[];enemyShots=[];e.nextWord();e.mission(`优先击中 ${e.target.zh} · ${e.target.en} 可得额外奖励；消灭所有敌人通关`)}setup();e.move=p=>x=Arcade.clamp(p.x,30,870);e.tap=()=>{if(fire<=0){shots.push({x,y:530});fire=.28}};
 e.update=dt=>{x=Arcade.clamp(x+((e.keys.has('ArrowRight')?1:0)-(e.keys.has('ArrowLeft')?1:0))*320*dt,30,870);fire-=dt;enemyFire-=dt;if(e.keys.has(' ')&&fire<=0)e.tap();step+=dt;if(step>Math.max(.07,.62-enemies.length*.001-(40-enemies.length)*.012-e.level*.05)){step=0;let edge=enemies.some(a=>a.x+dir*15<40||a.x+dir*15>860);if(edge){dir*=-1;enemies.forEach(a=>a.y+=22)}else enemies.forEach(a=>a.x+=dir*15)}if(enemyFire<=0&&enemies.length){let a=Arcade.pick(enemies);enemyShots.push({x:a.x,y:a.y});enemyFire=Math.max(.28,1.15-e.level*.18)}ufo.x+=65*dt;if(ufo.x>980)ufo.x=-180;
   for(const s of shots){s.y-=470*dt;let a=enemies.find(a=>Math.abs(a.x-s.x)<25&&Math.abs(a.y-s.y)<18);if(a){a.dead=true;s.dead=true;e.score+=a.word.en===e.target.en?60:20}if(Math.abs(s.x-ufo.x)<35&&Math.abs(s.y-ufo.y)<15){e.score+=150;ufo.x=-300;s.dead=true}}
   for(const s of enemyShots){s.y+=(170+e.level*35)*dt;if(Math.abs(s.x-x)<24&&s.y>515&&s.y<553){s.dead=true;e.hit()}}for(const s of [...shots,...enemyShots]){let shield=shields.find(a=>Math.abs(a.x-s.x)<8&&Math.abs(a.y-s.y)<9);if(shield){shield.dead=true;s.dead=true}}shots=shots.filter(s=>s.y>-20&&!s.dead);enemyShots=enemyShots.filter(s=>s.y<610&&!s.dead);shields=shields.filter(a=>!a.dead);enemies=enemies.filter(a=>!a.dead);if(enemies.some(a=>a.y>490))e.end(false,'敌阵突破防线');else if(!enemies.length){if(e.level>=e.stageLimit)e.end(true,'本盘敌阵全部击退！');else {e.level++;setup()}}e.hud()};
 e.draw=()=>{enemies.forEach(a=>{e.rect(a.x-22,a.y-13,44,26,['#e9bf6d','#a6d39b','#9db9e6'][e.level-1],5);e.label(a.word,a.x,a.y+5,40,11,'#17243b')});shields.forEach(a=>e.rect(a.x,a.y,11,11,'#7bd0ae'));shots.forEach(s=>e.rect(s.x-2,s.y,4,14,'#e9f8bf'));enemyShots.forEach(s=>e.rect(s.x-3,s.y,6,12,'#f389a1'));e.rect(x-25,535,50,16,'#77e6bd',5);e.rect(x-4,522,8,15,'#77e6bd');e.rect(ufo.x-30,25,60,20,'#d6819f',10)};e.state={get enemies(){return enemies},get shields(){return shields},get shots(){return shots}};
});
Arcade.register('G27',()=>{
 const e=Arcade.start('G27','四方向驾驶飞机并射击。每关 3 次翻滚可短暂无敌；击破编队、捡取火力补给，击败关底大型飞机。共 3 关，碰撞或中弹扣生命。',[{key:' ',label:'射击'},{key:'x',label:'翻滚'}]);
 let player={x:450,y:500},enemies=[],shots=[],enemyShots=[],drops=[],spawn=0,fire=0,rolls=3,rolling=0,stageTime=0,bossSpawned=false,power=1;
 function mission(){e.mission(`第 ${e.level} 关空战 · 词汇奖励：${e.target.zh} · ${e.target.en}　击败关底飞机`)}mission();e.move=p=>{if(e.pointer.down){player.x=Arcade.clamp(p.x,25,875);player.y=Arcade.clamp(p.y,70,565)}};e.tap=()=>{if(fire<=0){for(let i=0;i<power;i++)shots.push({x:player.x+(i-(power-1)/2)*16,y:player.y-24});fire=.18}};
 e.update=dt=>{stageTime+=dt;spawn-=dt;fire-=dt;rolling=Math.max(0,rolling-dt);player.x=Arcade.clamp(player.x+((e.keys.has('ArrowRight')?1:0)-(e.keys.has('ArrowLeft')?1:0))*270*dt,25,875);player.y=Arcade.clamp(player.y+((e.keys.has('ArrowDown')?1:0)-(e.keys.has('ArrowUp')?1:0))*270*dt,50,570);if(e.keys.has(' ')||e.pointer.down)e.tap();if(e.pressed.has('x')&&rolls>0&&rolling<=0){rolls--;rolling=1.5;e.invincible=1.5}if(!bossSpawned&&stageTime<22&&spawn<=0){let origin=Arcade.rand(70,750);for(let i=0;i<3;i++)enemies.push({x:origin+i*45,y:-50-i*40,base:origin+i*45,phase:Math.random()*6,hp:1,boss:false,fire:Arcade.rand(.7,2),word:Arcade.pick(e.pool)});spawn=1.4}if(stageTime>=24&&!bossSpawned){enemies.push({x:450,y:-90,base:450,hp:25+e.level*10,boss:true,fire:1,phase:0,word:e.target});bossSpawned=true}
   for(const a of enemies){a.y+=dt*(a.boss&&a.y>110?0:a.boss?65:100+e.level*20);a.x=a.base+Math.sin(e.elapsed*1.4+a.phase)*(a.boss?220:60);a.fire-=dt;if(a.fire<=0&&a.y>30){let dx=player.x-a.x,dy=player.y-a.y,d=Math.hypot(dx,dy)||1;enemyShots.push({x:a.x,y:a.y,vx:dx/d*170,vy:dy/d*170});if(a.boss)for(let vx of [-100,100])enemyShots.push({x:a.x,y:a.y,vx,vy:180});a.fire=a.boss?.8:1.8}if(Arcade.dist(a,player)<(a.boss?65:30)&&!rolling)e.hit()}
   for(const s of shots){s.y-=500*dt;let a=enemies.find(a=>Math.abs(a.x-s.x)<(a.boss?70:24)&&Math.abs(a.y-s.y)<(a.boss?40:24));if(a){s.dead=true;a.hp--;if(a.hp<=0){a.dead=true;e.score+=a.boss?1000:a.word.en===e.target.en?100:40;if(!a.boss&&Math.random()<.2)drops.push({x:a.x,y:a.y})}}}for(const s of enemyShots){s.x+=s.vx*dt;s.y+=s.vy*dt;if(Arcade.dist(s,player)<18){s.dead=true;if(!rolling)e.hit()}}for(const d of drops){d.y+=75*dt;if(Arcade.dist(d,player)<30){power=Math.min(3,power+1);d.dead=true;e.score+=50}}
   const bossDead=enemies.some(a=>a.boss&&a.dead);enemies=enemies.filter(a=>!a.dead&&a.y<660);shots=shots.filter(s=>!s.dead&&s.y>-30);enemyShots=enemyShots.filter(s=>!s.dead&&s.y<640&&s.x>-30&&s.x<930);drops=drops.filter(d=>!d.dead&&d.y<640);if(bossDead){if(e.level>=e.stageLimit){e.end(true,'本盘空战完成！');return}e.level++;stageTime=0;bossSpawned=false;enemies=[];enemyShots=[];rolls=3;e.nextWord();mission()}e.hud(`生命 ${e.lives} · 翻滚 ${rolls} · 火力 ${power} · 第 ${e.level} 关`)};
 function plane(x,y,size,color,up){e.rect(x-size*.12,y-size*.55,size*.24,size,color,5);e.rect(x-size*.65,y-size*.08,size*1.3,size*.2,color,4);e.rect(x-size*.35,y+(up?.3:-.4)*size,size*.7,size*.12,color,3)}
 e.draw=()=>{e.rect(0,0,900,600,'#153e59');for(let i=0;i<15;i++)e.rect((i*193)%900,((i*91+e.elapsed*70)%650)-50,80,3,'#2c5970');enemies.forEach(a=>{plane(a.x,a.y,a.boss?110:36,a.boss?'#eab477':'#da939c',false);e.label(a.word,a.x,a.y+35,a.boss?100:42,12,'#edf3ff');if(a.boss)e.text(`HP ${a.hp}`,a.x,a.y-65,18)});shots.forEach(s=>e.rect(s.x-2,s.y,4,17,'#f8efb6'));enemyShots.forEach(s=>e.circle(s.x,s.y,5,'#ff8d88'));drops.forEach(d=>e.word('P',d.x,d.y));if(!e.invincible||Math.floor(e.elapsed*10)%2)plane(player.x,player.y,40,rolling?'#b6a4f2':'#74e1bd',true)};e.state={player,get enemies(){return enemies},get rolls(){return rolls},get shots(){return shots}};
});
