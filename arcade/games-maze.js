function mazeGrid(w,h){const grid=Array.from({length:h},()=>Array(w).fill(1));const stack=[[1,1]];grid[1][1]=0;while(stack.length){let [c,r]=stack.at(-1),options=ArcadeRules.shuffle([[2,0],[-2,0],[0,2],[0,-2]]).filter(([dc,dr])=>c+dc>0&&r+dr>0&&c+dc<w-1&&r+dr<h-1&&grid[r+dr][c+dc]);if(!options.length){stack.pop();continue}let [dc,dr]=options[0];grid[r+dr/2][c+dc/2]=0;grid[r+dr][c+dc]=0;stack.push([c+dc,r+dr])}for(let r=2;r<h-1;r++)for(let c=2;c<w-1;c++)if(grid[r][c]&&Math.random()<.15&&((!grid[r-1][c]&&!grid[r+1][c])||(!grid[r][c-1]&&!grid[r][c+1])))grid[r][c]=0;return grid}
Arcade.register('G21',()=>{
  'use strict';
  const e=Arcade.start('G21','方向键或 WASD 转向，也可轻点前进方向。采齐露珠，每 12 颗有单词奖励。四角金种子提供 7 秒能量，碰到蓝色巡游虫可得分。左右花门互通。');
  const host=round,signal=host.abort.signal,{canvas,ctx}=e;
  const stage=canvas.closest('.stage'),find=s=>stage.querySelector(s);
  const audio=ArcadeKit.sound(signal);
  ArcadeKit.quality(stage,signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const W=19,H=15,S=52,dirs=[[1,0],[-1,0],[0,1],[0,-1]],key=(c,r)=>c+','+r;
  canvas.width=W*S;canvas.height=H*S;
  canvas.setAttribute('aria-label','露珠花园。方向键或 WASD 转向，P 暂停。');
  const word=document.createElement('button'),meter=document.createElement('span'),sound=document.createElement('button');
  word.className='dew-word';word.title='点读当前单词';
  meter.className='dew-meter';meter.setAttribute('role','status');
  find('#mission').append(word,meter);find('#arcade-pause').after(sound);
  const showSound=()=>{sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled))};
  on(sound,'click',()=>{audio.toggle();showSound()});showSound();
  on(word,'click',()=>{
    if(!audio.enabled){notice('声音已关');return}
    audio.pronounce(e.target.en,()=>notice('暂无本机英语语音'));
  });
  let grid,dots,power,player,bugs,direction=[1,0],wanted=[1,0],timer=0,bugTimer=0,fright=0,eaten=0;
  let message='',until=0,previousHud='',garden=null,dirty=true;
  const live=()=>host===round&&e.running&&!e.paused&&!host.done;
  function notice(text){message=text;until=e.elapsed+1.3;dirty=true}
  function term(){
    e.nextWord();word.textContent=e.target.en+' · '+e.target.zh;
    word.setAttribute('aria-label','听发音：'+word.textContent);
  }
  function hud(){
    const extra='生命 '+e.lives+' · 露珠 '+dots.size;
    if(previousHud!==e.score+extra){e.hud(extra);previousHud=e.score+extra;word.style.setProperty('--progress',(eaten%12)*100/12+'%')}
    const status=fright?'能量 '+Math.ceil(fright)+' 秒':e.elapsed<until?message:e.invincible?'保护 '+Math.ceil(e.invincible)+' 秒':
      (Math.floor(e.elapsed/12)%3?'追逐':'巡游')+' · '+(12-eaten%12)+' 颗换词';
    if(meter.textContent!==status)meter.textContent=status;
  }
  function setup(){
    grid=mazeGrid(W,H);for(let c=0;c<W;c++)grid[7][c]=0;
    dots=new Set();
    for(let r=1;r<H-1;r++)for(let c=1;c<W-1;c++)if(!grid[r][c])dots.add(key(c,r));
    power=new Set([key(1,1),key(17,1),key(1,13),key(17,13)]);
    garden=null;reset();term();hud();
  }
  function reset(){
    player={c:1,r:7};
    bugs=Array.from({length:4},(_,i)=>({c:8+i,r:7,home:i,last:[0,1],dead:0}));
    e.invincible=2;fright=0;
  }
  function next(c,r,dc,dr){
    let nc=c+dc,nr=r+dr;
    if(nr===7)nc=(nc+W)%W;
    if(nr<0||nr>=H||nc<0||nc>=W||grid[nr][nc])return null;
    return {c:nc,r:nr};
  }
  function collide(){
    for(const g of bugs)if(!g.dead&&g.c===player.c&&g.r===player.r){
      if(fright>0){g.dead=2;e.score+=200;audio.notes([493,740,988])}
      else if(!e.invincible){
        audio.notes([349,220]);e.hit();if(!live())return;
        reset();notice('碰到巡游虫 · 生命 −1');break;
      }
    }
  }
  // Reuse the distance field when several visitors follow the same trail.
  function distances(target){
    const steps=new Map([[key(target.c,target.r),0]]),queue=[target];
    for(let i=0;i<queue.length;i++){
      const p=queue[i],d=steps.get(key(p.c,p.r));
      for(const dir of dirs){
        const n=next(p.c,p.r,...dir);if(!n)continue;
        const k=key(n.c,n.r);
        if(!steps.has(k)){steps.set(k,d+1);queue.push(n)}
      }
    }
    return steps;
  }
  function move(actor,n){
    actor.from={c:actor.c,r:actor.r,time:e.elapsed};
    Object.assign(actor,n);
  }
  function patrol(){
    const scatter=Math.floor(e.elapsed/12)%3===0,shared=scatter?null:distances(player);
    for(const g of bugs){
      if(g.dead){
        g.dead=Math.max(0,g.dead-.2);
        if(!g.dead){g.c=9;g.r=7;g.from=null}
        continue;
      }
      const options=dirs.map(d=>({d,p:next(g.c,g.r,...d)})).filter(o=>o.p);
      const ahead=options.filter(o=>o.d[0]!==-g.last[0]||o.d[1]!==-g.last[1]);
      const turns=ahead.length?ahead:options;
      const routes=shared||distances({c:g.home%2?17:1,r:g.home<2?1:13});
      const cost=o=>routes.get(key(o.p.c,o.p.r))??999;
      turns.sort((a,b)=>fright?cost(b)-cost(a):cost(a)-cost(b));
      if(turns.length){move(g,turns[0].p);g.last=turns[0].d}
    }
    collide();
  }

  const arrows=['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'];
  const bindings={d:0,a:1,s:2,w:3};
  on(window,'keydown',ev=>{
    if(!live()||ev.altKey||ev.metaKey||ev.ctrlKey)return;
    const k=ev.key.toLowerCase(),i=bindings[k]??arrows.indexOf(ev.key);
    if(i>=0){ev.preventDefault();wanted=dirs[i];if(k in bindings)e.keys.add(k)}
  });
  on(window,'keyup',ev=>e.keys.delete(ev.key.toLowerCase()));
  function cancel(){
    wanted=direction;e.keys.clear();e.pressed.clear();e.pointer.down=false;
  }
  on(window,'blur',cancel);on(find('#arcade-pause'),'click',cancel);
  on(document,'visibilitychange',()=>{if(document.hidden&&live())find('#arcade-pause').click()});
  for(const [i,k] of arrows.entries()){
    const b=find('[data-key="'+k+'"]');
    b.setAttribute('aria-label',['向右','向左','向下','向上'][i]);
    on(b,'pointerdown',ev=>{if(live()&&ev.isPrimary)wanted=dirs[i];else e.keys.delete(k)});
    on(b,'click',ev=>{if(live()&&!ev.detail)wanted=dirs[i]});
    on(b,'pointercancel',cancel);
    on(b,'lostpointercapture',()=>e.keys.delete(k));
  }
  stage.addEventListener('touchcancel',cancel,{signal,capture:true,passive:true});
  on(canvas,'pointercancel',cancel);
  e.tap=p=>{
    const dx=p.x*W/900-player.c-.5,dy=p.y*H/600-player.r-.5;
    wanted=Math.abs(dx)>Math.abs(dy)?[Math.sign(dx),0]:[0,Math.sign(dy)];
  };
  e.update=dt=>{
    if(!live())return;
    fright=Math.max(0,fright-dt);timer+=dt;bugTimer+=dt;
    for(const [i,k] of arrows.entries())if(e.keys.has(k))wanted=dirs[i];
    for(const [k,i] of Object.entries(bindings))if(e.keys.has(k))wanted=dirs[i];
    if(timer>.12){
      timer=0;
      let n=next(player.c,player.r,...wanted);
      if(n)direction=wanted;else n=next(player.c,player.r,...direction);
      if(n)move(player,n);
      const k=key(player.c,player.r);
      if(dots.delete(k)){
        e.score+=10;eaten++;
        if(eaten%12===0){e.score+=30;term();notice('单词奖励 +30');audio.notes([523,659,784])}
        else if(eaten%4===0)audio.notes([495],.08);
      }
      if(power.delete(k)){fright=7;bugs.forEach(g=>g.last=g.last.map(v=>-v));audio.notes([392,588,784])}
      collide();if(!live())return;
      if(!dots.size){
        if(e.level>=e.stageLimit){e.end(true,'本盘迷宫完成！');return}
        e.level++;setup();
      }
    }
    if(bugTimer>(fright?.27:Math.max(.15,.24-e.level*.018))){bugTimer=0;patrol()}
    if(live())hud();
  };
  // Cache the maze at its natural scale. Motion is visual only; all rule checks use cells.
  const sheet=new Image();
  const stamps=[];
  sheet.onload=()=>{
    // Pre-filter the detailed foliage once rather than resampling the full atlas per frame.
    for(let id=0;id<9;id++){
      const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
      const c=stamp.getContext('2d');c.imageSmoothingQuality='high';
      c.drawImage(sheet,id%3*256,Math.floor(id/3)*256,256,256,0,0,64,64);
      stamps.push(stamp);
    }
    garden=null;dirty=true;
  };
  sheet.src='assets/v2/grove-atlas.webp';
  const colors=['#ffd263','#ff8dad','#4cd1bc','#af96ff','#ffa750','#91e8ff','#48815c','#ffe18c','#fff3cd'];
  function sprite(c,id,x,y,size){
    if(stamps[id]){
      c.drawImage(stamps[id],x-size/2,y-size/2,size,size);
    }else{
      c.fillStyle=colors[id];c.beginPath();
      if(id===6)c.roundRect(x-size*.45,y-size*.45,size*.9,size*.9,12);
      else c.arc(x,y,size*.37,0,Math.PI*2);
      c.fill();
    }
  }
  function paint(){
    garden=document.createElement('canvas');garden.width=canvas.width;garden.height=canvas.height;
    const c=garden.getContext('2d');
    const grad=c.createLinearGradient(0,0,0,garden.height);
    grad.addColorStop(0,'#183c3d');grad.addColorStop(.6,'#102730');grad.addColorStop(1,'#1e3741');
    c.fillStyle=grad;c.fillRect(0,0,garden.width,garden.height);
    for(let r=0;r<H;r++)for(let j=0;j<W;j++){
      const x=(j+.5)*S,y=(r+.5)*S;
      if(grid[r][j]){
        const edge=!grid[r+1]?.[j]&&r<H-1;
        if(edge){
          c.fillStyle='#082221';c.fillRect(x-S/2,y+S/2-5,S,11);
        }
        sprite(c,6,x,y,S*1.15);
        if(edge){
          const rim=c.createLinearGradient(0,y+6,0,y+S/2);
          rim.addColorStop(0,'#08242100');rim.addColorStop(1,'#08242190');
          c.fillStyle=rim;c.fillRect(x-S/2,y+6,S,S/2-6);
        }
        if((r*23+j*17)%19===0)sprite(c,8,x+9,y-7,20);
      }else if(r===7&&(j===0||j===18)){
        c.strokeStyle='#8ce9ea';c.lineWidth=5;c.lineCap='round';
        c.beginPath();c.moveTo(x,y-12);c.lineTo(x+(j?10:-10),y);c.lineTo(x,y+12);c.stroke();
      }
    }
  }
  function actor(a,id){
    const prev=a.from,t=!prev||lite()?1:Math.min(1,(e.elapsed-prev.time)/.085);
    const col=t===1||Math.abs(a.c-prev.c)>1?a.c:prev.c+(a.c-prev.c)*t;
    const row=t===1?a.r:prev.r+(a.r-prev.r)*t;
    const x=(col+.5)*S,y=(row+.5)*S;
    ctx.save();ctx.translate(x,y);
    if(id===0){
      ctx.lineWidth=4;ctx.strokeStyle=e.invincible?'#b9ffec':'#ffcf63';
      ctx.beginPath();ctx.arc(0,0,S*.55,0,Math.PI*2);ctx.stroke();
      if(direction[0]===-1)ctx.scale(-1,1);
      if(direction[1])ctx.rotate(direction[1]*Math.PI/2);
    }else if(id===5){
      ctx.strokeStyle='#a2f7ff';ctx.lineWidth=3;ctx.setLineDash([5,5]);
      ctx.beginPath();ctx.arc(0,0,S*.51,0,Math.PI*2);ctx.stroke();
    }
    sprite(ctx,id,0,0,id===0?S*1.23:S*1.14);ctx.restore();
  }
  let drawn=-1;
  e.shouldDraw=()=>dirty||live()&&e.elapsed-drawn>=(lite()?.038:.014);
  e.draw=()=>{
    dirty=false;drawn=e.elapsed;
    if(!garden)paint();
    ctx.drawImage(garden,0,0);
    if(!lite()){ctx.shadowColor='#ffcf67';ctx.shadowBlur=7}
    ctx.beginPath();
    for(let r=1;r<H-1;r++)for(let c=1;c<W-1;c++){
      const k=key(c,r);if(!dots.has(k)||power.has(k))continue;
      const x=(c+.5)*S,y=(r+.5)*S;
      ctx.moveTo(x+5,y);ctx.arc(x,y,5,0,Math.PI*2);
    }
    ctx.fillStyle='#ffedbb';ctx.fill();ctx.shadowBlur=0;
    for(const k of power){
      const [c,r]=k.split(',').map(Number),x=(c+.5)*S,y=(r+.5)*S;
      sprite(ctx,7,x,y,S*(lite()?.95:1+.08*Math.sin(e.elapsed*4)));
    }
    for(const g of bugs)if(!g.dead)actor(g,fright?5:g.home+1);
    actor(player,0);
  };
  setup();
});
Arcade.register('G24',()=>{
 const e=Arcade.start('G24','方向键驾驶坦克，按住射击。砖墙可打碎，钢墙阻挡，水域不可通行。保护底部基地，击毁本关 12 辆敌车进入下一关，共 3 关；基地被击中立即失败。',[{key:' ',label:'射击'}]);
 const W=21,H=17,S=31,ox=124,oy=34;let map,player,bullets=[],enemies=[],spawn=0,kills=0,spawned=0,fire=0,base={c:10,r:15},drops=[],freeze=0;const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
 function setup(){map=Array.from({length:H},(_,r)=>Array.from({length:W},(_,c)=>r===0||c===0||r===H-1||c===W-1?2:0));for(let r=3;r<13;r++)for(let c=2;c<W-2;c++)if(Math.random()<.25)map[r][c]=Math.random()<.12?2:1;for(let c=8;c<=12;c++)map[14][c]=1;map[15][9]=map[15][11]=1;map[15][10]=4;map[8][5]=map[8][6]=3;player={x:ox+7*S+S/2,y:oy+15*S+S/2,dir:0,upgrade:0};bullets=[];enemies=[];spawned=0;kills=0;drops=[];e.nextWord();e.mission(`保护基地 · 击毁 12 辆敌车　目标词 ${e.target.zh} · ${e.target.en}`)}
 const tile=(x,y)=>({c:Math.floor((x-ox)/S),r:Math.floor((y-oy)/S)});function blocked(x,y){for(let [dx,dy]of [[-11,-11],[11,-11],[-11,11],[11,11]]){let p=tile(x+dx,y+dy);if(!map[p.r]||map[p.r][p.c]!==0)return true}return false}
 function shoot(a,enemy){let d=dirs[a.dir];bullets.push({x:a.x+d[0]*19,y:a.y+d[1]*19,dx:d[0],dy:d[1],enemy,owner:a})}
 e.update=dt=>{freeze=Math.max(0,freeze-dt);spawn-=dt;fire-=dt;if(spawn<0&&spawned<12&&enemies.length<4){let c=[2,10,18][spawned%3];enemies.push({x:ox+c*S+S/2,y:oy+S*1.5,dir:2,timer:0,fire:1.5,word:e.pool[spawned%e.pool.length]});spawned++;spawn=2}let dir=e.keys.has('ArrowUp')?0:e.keys.has('ArrowRight')?1:e.keys.has('ArrowDown')?2:e.keys.has('ArrowLeft')?3:-1;if(dir>=0){player.dir=dir;let d=dirs[dir],nx=player.x+d[0]*140*dt,ny=player.y+d[1]*140*dt;if(!blocked(nx,ny)){player.x=nx;player.y=ny}}if((e.keys.has(' ')||e.pointer.down)&&fire<0&&bullets.filter(b=>!b.enemy).length<(player.upgrade?2:1)){shoot(player,false);fire=.3}
   for(const a of enemies)if(!freeze){a.timer-=dt;a.fire-=dt;let d=dirs[a.dir],nx=a.x+d[0]*70*dt,ny=a.y+d[1]*70*dt;if(blocked(nx,ny)||a.timer<0){a.dir=Math.random()<.5?2:Math.floor(Math.random()*4);a.timer=Arcade.rand(.5,1.5)}else {a.x=nx;a.y=ny}if(a.fire<0){shoot(a,true);a.fire=Arcade.rand(.9,2)}if(Arcade.dist(a,player)<25)e.hit()}
   for(const b of bullets){b.x+=b.dx*(b.enemy?240:360)*dt;b.y+=b.dy*(b.enemy?240:360)*dt;let p=tile(b.x,b.y),t=map[p.r]?.[p.c];if(t===undefined){b.dead=true;continue}if(t===1){map[p.r][p.c]=0;b.dead=true}else if(t===2)b.dead=true;else if(t===4){b.dead=true;e.end(false,'基地被击毁');return}if(b.enemy){if(Arcade.dist(b,player)<19){b.dead=true;e.hit()}}else {let a=enemies.find(a=>Arcade.dist(a,b)<21);if(a){a.dead=true;b.dead=true;kills++;e.score+=a.word.en===e.target.en?200:100;if(Math.random()<.3)drops.push({x:a.x,y:a.y,type:Math.random()<.5?'star':'freeze'})}}}
   for(const b of bullets)if(!b.dead&&bullets.some(a=>a!==b&&a.enemy!==b.enemy&&Arcade.dist(a,b)<10)){b.dead=true}bullets=bullets.filter(b=>!b.dead);enemies=enemies.filter(a=>!a.dead);drops.forEach(d=>{if(Arcade.dist(player,d)<28){if(d.type==='star')player.upgrade=1;else freeze=5;d.dead=true;e.score+=50}});drops=drops.filter(d=>!d.dead);if(kills>=12){if(e.level>=e.stageLimit){e.end(true,'基地守住了，本盘完成！');return}e.level++;setup()}e.hud(`生命 ${e.lives} · 敌车 ${kills}/12 · 第 ${e.level} 关`)};
 e.draw=()=>{for(let r=0;r<H;r++)for(let c=0;c<W;c++){let t=map[r][c],x=ox+c*S,y=oy+r*S;if(t===1){e.rect(x+1,y+1,S-2,S-2,'#a86c4c');e.rect(x,y+14,S,2,'#d49b72');e.rect(x+14,y,2,14,'#d49b72')}if(t===2)e.rect(x+1,y+1,S-2,S-2,'#788a9d');if(t===3)e.rect(x,y,S,S,'#4b93bc');if(t===4){e.rect(x+1,y+1,S-2,S-2,'#f0c76f');e.text('基',x+S/2,y+23,20,'#14253b')}}function tank(a,color){e.rect(a.x-14,a.y-14,28,28,color,3);e.circle(a.x,a.y,9,'#1a3041');let d=dirs[a.dir];e.rect(a.x+(d[0]<0?-22:-3),a.y+(d[1]<0?-22:-3),d[0]?25:6,d[1]?25:6,color)}tank(player,'#79e0ba');enemies.forEach(a=>tank(a,'#e7a07e'));bullets.forEach(b=>e.circle(b.x,b.y,3,'#f9f0c0'));drops.forEach(d=>e.word(d.type==='star'?'★':'❄',d.x,d.y))};e.state={get map(){return map},get player(){return player},get enemies(){return enemies},get bullets(){return bullets}};setup();
});
Arcade.register('G25',()=>{
 const e=Arcade.start('G25','在网格中放置炸弹，3 秒后十字爆炸。石柱挡爆炸，木箱可炸毁，炸弹会连锁。捡火力与容量奖励，消灭敌人并找到箱子下的出口。爆炸也会伤到自己。共 3 关。',[{key:' ',label:'放炸弹'}]);
 const W=13,H=11,S=46,ox=151,oy=48,key=(c,r)=>c+','+r;let grid,player,bombs=[],flames=[],enemies=[],drops=[],capacity=1,range=2,moveClock=0,enemyClock=0,exit={c:11,r:9},time=120;const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
 function setup(){grid=Array.from({length:H},(_,r)=>Array.from({length:W},(_,c)=>r===0||c===0||r===H-1||c===W-1||r%2===0&&c%2===0?2:Math.random()<.48?1:0));for(let [c,r]of [[1,1],[2,1],[1,2],[11,1],[10,1],[11,2],[1,9],[2,9],[1,8],[11,9],[10,9],[11,8]])grid[r][c]=0;grid[exit.r][exit.c]=1;player={c:1,r:1};enemies=[{c:11,r:1},{c:1,r:9},{c:11,r:8}];bombs=[];flames=[];drops=[];time=120;e.nextWord();e.mission(`炸箱、击败追兵、走入右下出口 · 词汇 ${e.target.en} = ${e.target.zh}`)}
 function allowed(c,r){return grid[r]?.[c]===0&&!bombs.some(b=>b.c===c&&b.r===r)}
 function place(){if(bombs.length<capacity&&!bombs.some(b=>b.c===player.c&&b.r===player.r))bombs.push({c:player.c,r:player.r,time:3,range})}
 function explode(b){if(b.dead)return;b.dead=true;let cells=[{c:b.c,r:b.r}];for(let [dc,dr]of dirs)for(let n=1;n<=b.range;n++){let c=b.c+dc*n,r=b.r+dr*n,t=grid[r]?.[c];if(t===undefined||t===2)break;cells.push({c,r});if(t===1){grid[r][c]=0;e.score+=15;if(Math.random()<.3&&!(c===exit.c&&r===exit.r))drops.push({c,r,type:Math.random()<.5?'fire':'bomb',word:Arcade.pick(e.pool)});break}}for(const p of cells){flames.push({...p,time:.65});let chain=bombs.find(q=>q!==b&&!q.dead&&q.c===p.c&&q.r===p.r);if(chain)explode(chain)}}
 e.tap=p=>{let c=Math.floor((p.x-ox)/S),r=Math.floor((p.y-oy)/S),dc=c-player.c,dr=r-player.r;if(Math.abs(dc)+Math.abs(dr)===1&&allowed(c,r))Object.assign(player,{c,r});else place()};
 e.update=dt=>{time-=dt;moveClock-=dt;enemyClock-=dt;if(e.pressed.has(' '))place();if(moveClock<=0){let dir=e.keys.has('ArrowUp')?0:e.keys.has('ArrowRight')?1:e.keys.has('ArrowDown')?2:e.keys.has('ArrowLeft')?3:-1;if(dir>=0){let [dc,dr]=dirs[dir],c=player.c+dc,r=player.r+dr;if(allowed(c,r))Object.assign(player,{c,r});moveClock=.12}}for(const b of bombs){b.time-=dt;if(b.time<=0)explode(b)}bombs=bombs.filter(b=>!b.dead);flames.forEach(f=>f.time-=dt);flames=flames.filter(f=>f.time>0);
   if(enemyClock<=0){enemyClock=.38;for(const a of enemies){let options=ArcadeRules.shuffle(dirs).map(([dc,dr])=>({c:a.c+dc,r:a.r+dr})).filter(p=>allowed(p.c,p.r)&&!flames.some(f=>f.c===p.c&&f.r===p.r));options.sort((a,b)=>Math.abs(a.c-player.c)+Math.abs(a.r-player.r)-Math.abs(b.c-player.c)-Math.abs(b.r-player.r));if(options.length)Object.assign(a,Math.random()<.65?options[0]:Arcade.pick(options))}}
   for(const a of enemies)if(flames.some(f=>f.c===a.c&&f.r===a.r)){a.dead=true;e.score+=150}enemies=enemies.filter(a=>!a.dead);if(flames.some(f=>f.c===player.c&&f.r===player.r)||enemies.some(a=>a.c===player.c&&a.r===player.r)){if(!e.invincible){e.hit();player={c:1,r:1}}}drops.forEach(d=>{if(d.c===player.c&&d.r===player.r){if(d.type==='fire')range=Math.min(5,range+1);else capacity=Math.min(4,capacity+1);e.score+=50;d.dead=true}});drops=drops.filter(d=>!d.dead);if(!enemies.length&&grid[exit.r][exit.c]===0&&player.c===exit.c&&player.r===exit.r){if(e.level>=e.stageLimit){e.end(true,'本盘炸弹迷宫完成！');return}e.level++;setup()}if(time<=0)e.end(false,'本关时间用完');e.hud(`生命 ${e.lives} · 敌人 ${enemies.length} · 炸弹 ${capacity} / 火力 ${range} · ${Math.ceil(time)} 秒`)};
 e.draw=()=>{for(let r=0;r<H;r++)for(let c=0;c<W;c++){let x=ox+c*S,y=oy+r*S,t=grid[r][c];e.rect(x+1,y+1,S-2,S-2,t===2?'#607087':t===1?'#a47a52':'#234d46',5);if(t===1)e.label(e.pool[(r*W+c)%e.pool.length],x+S/2,y+S/2+4,S-6,13,'#f7dfb1')}if(!grid[exit.r][exit.c]){e.rect(ox+exit.c*S+6,oy+exit.r*S+4,S-12,S-8,enemies.length?'#7d8790':'#f3cb78',6);e.text('门',ox+exit.c*S+S/2,oy+exit.r*S+30,20,'#24354a')}flames.forEach(f=>e.rect(ox+f.c*S+2,oy+f.r*S+2,S-4,S-4,'#f4b154',8));bombs.forEach(b=>{e.circle(ox+b.c*S+S/2,oy+b.r*S+S/2,15,'#182334');e.text(Math.ceil(b.time),ox+b.c*S+S/2,oy+b.r*S+S/2+5,14,'#f9d789')});drops.forEach(d=>e.text(d.type==='fire'?'F':'B',ox+d.c*S+S/2,oy+d.r*S+30,24,'#f7d581'));enemies.forEach(a=>e.circle(ox+a.c*S+S/2,oy+a.r*S+S/2,15,'#e894a3'));e.player(ox+player.c*S+S/2,oy+player.r*S+S/2-7)};e.state={get grid(){return grid},get player(){return player},get bombs(){return bombs},get flames(){return flames},explode};setup();
});
