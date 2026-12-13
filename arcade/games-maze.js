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
  'use strict';
  const host=round,signal=host.abort.signal,audio=ArcadeKit.sound(signal);
  const course=ArcadeRules.normalize(words),level=(ArcadeCampaign.current()?.index??0)+1;
  const slots=ArcadeRules.shuffle(course.slice(0,4));
  const order=course.slice(0,slots.length);
  const maps=[
    [8,12,16,18,30,32,36,40],
    [2,9,11,12,19,22,26,29,36,37,39,46],
    [3,11,16,18,21,23,25,27,30,32,37,45]
  ];
  const leaves=new Set(maps[level-1]),corners=[0,6,48,42],center=24;
  const help='看中文，走到对应英文编号的花芽。横竖移动，不能穿过树叶。按顺序点亮所有花芽后，回中央修复棱镜。点词听发音，P 暂停。';
  shell('G24','晶格守护',`
    <section class="garden">
      <div class="garden-tray">
        <div class="garden-grid" role="group" aria-label="花园，方向键或 WASD 移动，P 暂停"></div>
      </div>
      <div class="garden-console">
        <div class="garden-caption"><span>寻找</span><strong class="garden-clue" aria-live="polite"></strong><time class="garden-clock"></time></div>
        <div class="garden-bank"></div>
        <div class="garden-note" role="status"></div>
        <div class="garden-actions">
          <div class="garden-arrows">
            <button data-step="-1" aria-label="左">←</button><button data-step="-7" aria-label="上">↑</button>
            <button data-step="7" aria-label="下">↓</button><button data-step="1" aria-label="右">→</button>
          </div>
          <button class="garden-sound"></button><button id="arcade-pause">暂停</button>
        </div>
      </div>
      <div class="garden-curtain"><div>
        <small>PRISM GARDEN</small><h2>晶格守护</h2>
        <p>读中文，找对应的英文编号。<br>点同排或同列的格子，也可以拖动光盘。<br>绕开树叶，点亮花芽后回中央。</p>
        <button id="arcade-start">进入花园</button>
      </div></div>
    </section>`,help);
  const garden=document.querySelector('.garden'),find=q=>garden.querySelector(q);
  ArcadeKit.quality(garden,signal);
  const grid=find('.garden-grid'),bank=find('.garden-bank'),clue=find('.garden-clue'),note=find('.garden-note');
  const clock=find('.garden-clock'),curtain=find('.garden-curtain'),start=find('#arcade-start'),sound=find('.garden-sound');
  const panel=find('.garden-console'),pause=find('#arcade-pause');
  const fresh=()=>host===round&&!host.done&&!signal.aborted;
  const lit=new Set();
  let current=center,score=0,playing=false,gesture=null,remaining=[90,75,60][level-1]*1000;
  let deadline=0,clockJob=0,lastSecond=-1;
  const petals=slots.map((w,i)=>{
    const b=document.createElement('button'),badge=document.createElement('b'),word=document.createElement('strong');
    b.className='garden-word';b.dataset.bud=i;b.dataset.tint=i%3;
    badge.textContent=i+1;word.textContent=w.en;
    b.setAttribute('aria-label','听发音 '+(i+1)+' '+w.en);
    b.append(badge,word);bank.append(b);
    on(b,'click',()=>{
      if(!playing||!fresh())return;
      if(!audio.enabled){note.textContent='声音已关';return}
      audio.pronounce(w.en,()=>{if(playing&&fresh())note.textContent='暂无本机英文发音'});
    });
    return b;
  });
  const cells=Array.from({length:49},(_,i)=>{
    const b=document.createElement('button'),n=corners.indexOf(i),bud=n>=0&&n<slots.length;
    b.dataset.cell=i;b.tabIndex=-1;
    b.dataset.kind=leaves.has(i)?'leaf':i===center?'prism':bud?'bud':'path';
    if(bud){b.dataset.bud=n;b.dataset.tint=n%3;b.textContent=n+1}
    const label=bud?'花芽 '+(n+1):i===center?'中央棱镜':leaves.has(i)?'树叶':'小径';
    b.setAttribute('aria-label',(1+Math.floor(i/7))+'行'+(i%7+1)+'列 '+label);
    grid.append(b);on(b,'click',ev=>{if(!ev.detail&&!gesture)travel(i)});
    return b;
  });
  const disc=document.createElement('span');disc.className='garden-disc';disc.setAttribute('aria-hidden','true');grid.append(disc);
  function render(message='点英文听发音 · 光盘可横竖移动'){
    cells.forEach((b,i)=>{
      const here=i===current;
      b.dataset.current=here;b.tabIndex=here?0:-1;
      if(here)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
    });
    disc.style.transform='translate('+(current%7)*100+'%,'+Math.floor(current/7)*100+'%)';
    petals.forEach((b,i)=>{
      const done=lit.has(i);
      b.classList.toggle('lit',done);cells[corners[i]].classList.toggle('lit',done);
    });
    const w=order[lit.size];
    // Repeated translations need a distinguishing clue without changing the lesson.
    const ambiguous=w&&slots.some(t=>t!==w&&t.zh.trim()===w.zh.trim());
    clue.textContent=w?w.zh+(ambiguous?' · '+(slots.indexOf(w)+1)+' 号':''):'回到中央棱镜';
    find('.garden-caption span').textContent=w?'寻找':'完成';
    note.textContent=message;
    updateScore('得分 '+score+' · '+lit.size+'/'+slots.length);
    sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  function stopClock(){clearTimeout(clockJob);gesture=null}
  signal.addEventListener('abort',stopClock,{once:true});
  function end(win){
    if(!playing||!fresh())return;
    playing=false;stopClock();
    finish('G24',score,win?'棱镜恢复了光彩！':'时间到 · 已点亮 '+lit.size+' 朵花芽',win);
  }
  function tick(){
    if(!playing||!fresh())return;
    remaining=Math.max(0,deadline-performance.now());
    const sec=Math.ceil(remaining/1000);
    if(sec!==lastSecond){
      lastSecond=sec;clock.textContent=sec+' 秒';clock.classList.toggle('urgent',sec<=10);
    }
    if(!remaining){end(false);return}
    clearTimeout(clockJob);
    clockJob=setTimeout(tick,remaining-(sec-1)*1000+2);
  }
  function visit(i){
    current=i;
    const n=corners.indexOf(i),w=slots[n];
    if(i===center&&lit.size===slots.length){score+=100;end(true);return}
    if(w&&!lit.has(n)){
      if(w===order[lit.size]){
        lit.add(n);score+=100;audio.notes([440,554,659]);
        render(w.en+' · '+w.zh+'  +100');
      }else{
        audio.notes([330,262]);render(w.en+' · '+w.zh+'，再找找');
      }
    }else render(lit.size===slots.length?'所有花芽已亮，回中央 +100':'横竖走到对应的花芽');
  }
  function travel(to){
    if(!playing||!fresh()||!cells[to]||to===current)return;
    if(performance.now()>=deadline){end(false);return}
    const row=Math.floor(current/7),sameRow=Math.floor(to/7)===row;
    if(!sameRow&&current%7!==to%7){note.textContent='先横走，再竖走，或反过来';return}
    const step=Math.sign(to-current)*(sameRow?1:7);
    for(let i=current+step;;i+=step){
      if(leaves.has(i)){note.textContent='树叶挡住了，换条小径';break}
      visit(i);
      if(!playing||i===to)break;
    }
    if(playing)cells[current].focus({preventScroll:true});
  }
  function advance(delta){
    const to=current+delta;
    if(Math.abs(delta)===1&&Math.floor(to/7)!==Math.floor(current/7))return;
    travel(to);
  }
  function cellAt(ev){
    const b=document.elementFromPoint(ev.clientX,ev.clientY);
    return b?.parentElement===grid&&b.hasAttribute('data-cell')?Number(b.dataset.cell):-1;
  }
  on(grid,'pointerdown',ev=>{
    if(!playing||!fresh()||gesture||!ev.isPrimary||ev.button!==0)return;
    const i=cellAt(ev);if(i<0)return;
    ev.preventDefault();grid.setPointerCapture(ev.pointerId);
    gesture={id:ev.pointerId,from:i,last:i,moved:false};
  });
  on(grid,'pointermove',ev=>{
    if(!gesture||gesture.id!==ev.pointerId)return;
    const i=cellAt(ev);if(i<0||i===gesture.last)return;
    gesture.last=i;gesture.moved=true;travel(i);
  });
  on(grid,'pointerup',ev=>{
    if(!gesture||gesture.id!==ev.pointerId)return;
    const i=cellAt(ev),g=gesture;gesture=null;
    if(i>=0&&(!g.moved||i!==g.last))travel(i);
  });
  for(const key of ['pointercancel','lostpointercapture'])on(grid,key,ev=>{if(gesture?.id===ev.pointerId)gesture=null});
  grid.addEventListener('touchcancel',()=>{gesture=null},{signal,capture:true,passive:true});
  for(const b of garden.querySelectorAll('[data-step]'))on(b,'click',()=>advance(Number(b.dataset.step)));
  function rest(){
    if(!playing||!fresh())return;
    tick();if(!playing)return;
    stopClock();playing=false;grid.inert=panel.inert=true;curtain.hidden=false;
    find('.garden-curtain h2').textContent='已暂停';start.textContent='继续探索';start.focus({preventScroll:true});
  }
  on(start,'click',()=>{
    if(playing||!fresh())return;
    playing=true;deadline=performance.now()+remaining;curtain.hidden=true;grid.inert=panel.inert=false;
    tick();cells[current].focus({preventScroll:true});
  });
  on(pause,'click',rest);
  on(sound,'click',()=>{audio.toggle();render()});
  on(window,'blur',rest);on(document,'visibilitychange',()=>{if(document.hidden)rest()});
  on(window,'keydown',ev=>{
    if(!fresh()||ev.ctrlKey||ev.metaKey||ev.altKey)return;
    const k=ev.key.toLowerCase();
    if(k==='p'&&!ev.repeat){ev.preventDefault();if(playing)rest();else if(start.textContent==='继续探索')start.click();return}
    if(!playing||gesture)return;
    const delta={a:-1,d:1,w:-7,s:7,arrowleft:-1,arrowright:1,arrowup:-7,arrowdown:7}[k];
    if(delta){ev.preventDefault();advance(delta)}
  });
  clock.textContent=remaining/1000+' 秒';grid.inert=panel.inert=true;
  render();
});
Arcade.register('G25',()=>{
  'use strict';
  const host=round,signal=host.abort.signal,audio=ArcadeKit.sound(signal);
  const level=(ArcadeCampaign.current()?.index??0)+1;
  const wordsInOrder=ArcadeRules.normalize(words).slice(0,4);
  const tokens=ArcadeRules.shuffle(wordsInOrder);
  const corner=[0,4,24,20],center=12,cardinal='NESW',steps=[-5,1,5,-1];
  const routes=[[12,7,2,1,0],[12,7,6,1,0],[12,7,2,1,6,5,0]];
  const rotate=i=>i%5*5+4-Math.floor(i/5);
  const turn=ports=>[...ports].map(p=>cardinal[(cardinal.indexOf(p)+1)%4]).join('');
  const bearing=(i,j)=>cardinal[steps.indexOf(j-i)];
  const tiles=Array.from({length:25},()=>({kind:'decor',ports:'',angle:0,channel:-1}));
  tiles[center]={kind:'source',ports:'NESW',channel:-1};
  let route=routes[level-1];
  for(let n=0;n<tokens.length;n++){
    tiles[corner[n]]={kind:'node',ports:'NESW',channel:n};
    // Rotate one solvable quarter across the board. Each color remains independent.
    const changed=ArcadeRules.shuffle(route.slice(1,-1)).slice(0,level);
    for(let k=1;k<route.length-1;k++){
      const i=route[k];
      let ports=bearing(i,route[k-1])+bearing(i,route[k+1]);
      if(changed.includes(i)){
        const turns=level===1?3:1+Math.floor(Math.random()*2)*2;
        for(let j=0;j<turns;j++)ports=turn(ports);
      }
      tiles[i]={kind:'pipe',ports,angle:0,channel:n};
    }
    route=route.map(rotate);
  }
  const help='读中文，找到对应的英文编号。点击光路顺时针旋转，让中央的光沿同色线路到达角落，再点编号确认。全亮后点中央出口。方向键移动，回车或空格选择，P 暂停。';
  shell('G25','光路连锁',`
    <section class="lumen">
      <div class="lumen-frame"><div class="lumen-grid" role="group" aria-label="光路，方向键移动，回车旋转或确认"></div></div>
      <div class="lumen-console">
        <div class="lumen-bar"><span>寻找</span><strong class="lumen-clue" aria-live="polite"></strong><time class="lumen-clock"></time></div>
        <div class="lumen-bank"></div>
        <div class="lumen-note" role="status"></div>
        <div class="lumen-actions"><button class="lumen-sound"></button><button id="arcade-pause">暂停</button></div>
      </div>
      <div class="lumen-cover"><div>
        <small>LUMEN LINKS</small><h2>光路连锁</h2>
        <p>看中文，找对应的英文编号。<br>点格子旋转光路，从中央连到同色角落。<br>点编号确认，全部点亮后点中央出口。</p>
        <button id="arcade-start">开启光路</button>
      </div></div>
    </section>`,help);
  const game=document.querySelector('.lumen'),find=s=>game.querySelector(s);
  ArcadeKit.quality(game,signal);
  const grid=find('.lumen-grid'),bank=find('.lumen-bank'),panel=find('.lumen-console');
  const clock=find('.lumen-clock'),clue=find('.lumen-clue'),note=find('.lumen-note');
  const cover=find('.lumen-cover'),start=find('#arcade-start'),sound=find('.lumen-sound');
  const current=()=>host===round&&!host.done&&!signal.aborted;
  let playing=false,focus=center,press=null,remaining=[90,80,70][level-1]*1000,deadline=0,job=0;
  const lit=new Set();
  const chips=tokens.map((w,i)=>{
    const b=document.createElement('button'),label=document.createElement('b'),word=document.createElement('strong');
    b.className='lumen-word';b.dataset.channel=i;
    label.textContent=i+1;word.textContent=w.en;b.append(label,word);
    b.setAttribute('aria-label','听发音 '+(i+1)+' '+w.en);
    bank.append(b);
    on(b,'click',()=>{
      if(!current()||!playing)return;
      if(!audio.enabled){note.textContent='声音已关';return}
      audio.pronounce(w.en,()=>{if(current()&&playing)note.textContent='暂无本机英语发音'});
    });
    return b;
  });
  const cells=tiles.map((t,i)=>{
    const b=document.createElement('button');
    b.dataset.cell=i;b.dataset.channel=t.channel;b.dataset.kind=t.kind;b.tabIndex=-1;
    if(t.kind==='node')b.textContent=t.channel+1;
    if(t.kind==='pipe'){
      const path=document.createElement('span');path.className='lumen-line';
      for(const letter of t.ports){
        const arm=document.createElement('i');arm.className='port-'+letter;path.append(arm);
      }
      b.append(path);
    }
    grid.append(b);
    on(b,'click',ev=>{if(!ev.detail&&!press)choose(i)});
    return b;
  });
  function connected(){
    const queue=[center],active=new Set(queue);
    for(const i of queue){
      const t=tiles[i];if(t.kind==='node')continue;
      for(const p of t.ports){
        const d=cardinal.indexOf(p),j=i+steps[d],other=tiles[j];
        if(!other||active.has(j)||Math.abs(i%5-j%5)>1)continue;
        if(i!==center&&other.channel!==t.channel)continue;
        if(!other.ports.includes(cardinal[(d+2)%4]))continue;
        active.add(j);queue.push(j);
      }
    }
    return active;
  }
  function render(message='点英文听发音 · 点光路旋转'){
    const active=connected();
    const ready=lit.size===tokens.length;
    for(let i=0;i<tiles.length;i++){
      const t=tiles[i],b=cells[i];
      const locked=lit.has(t.channel);
      b.dataset.ports=t.ports;b.dataset.powered=active.has(i);
      b.classList.toggle('lit',locked);
      let label='星纹装饰';
      if(t.kind==='pipe'){
        b.firstChild.style.transform='rotate('+t.angle+'deg)';
        label='光路 '+[...t.ports].map(p=>'上右下左'[cardinal.indexOf(p)]).join('、')+(active.has(i)?'，已接通':'，未接通');
      }else if(t.kind==='source'){
        b.dataset.open=ready;label=ready?'打开出口':'中央光源';
      }else if(t.kind==='node'){
        label=(t.channel+1)+' 号 '+tokens[t.channel].en+(locked?'，已确认':active.has(i)?'，可确认':'，未连通');
      }
      b.setAttribute('aria-label',label);
    }
    chips.forEach((b,i)=>b.classList.toggle('lit',lit.has(i)));
    const w=wordsInOrder[lit.size];
    const duplicate=w&&tokens.some(t=>t!==w&&t.zh.trim()===w.zh.trim());
    clue.textContent=w?w.zh+(duplicate?' · '+(tokens.indexOf(w)+1)+' 号':''):'点击中央出口';
    find('.lumen-bar span').textContent=w?'寻找':'完成';
    note.textContent=message;
    updateScore('得分 '+lit.size*100+' · '+lit.size+'/'+tokens.length);
    sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  function end(win){
    if(!current()||!playing)return;
    playing=false;clearTimeout(job);press=null;
    finish('G25',lit.size*100+(win?100:0),win?'光路全部连通！':'时间到 · 已点亮 '+lit.size+' 个词',win);
  }
  function tick(){
    if(!current()||!playing)return;
    remaining=Math.max(0,deadline-performance.now());
    if(!remaining){end(false);return}
    const sec=Math.ceil(remaining/1000);
    clock.textContent=sec+' 秒';clock.classList.toggle('urgent',sec<=10);
    clearTimeout(job);job=setTimeout(tick,remaining-(sec-1)*1000+2);
  }
  function move(i){
    cells[focus].tabIndex=-1;focus=i;cells[i].tabIndex=0;cells[i].focus({preventScroll:true});
  }
  on(grid,'focusin',ev=>{
    const b=ev.target.closest('[data-cell]');
    if(!b)return;
    cells[focus].tabIndex=-1;focus=Number(b.dataset.cell);b.tabIndex=0;
  });
  function choose(i){
    if(!current()||!playing||!tiles[i])return;
    if(performance.now()>=deadline){end(false);return}
    move(i);
    const t=tiles[i],k=t.channel;
    if(i===center){
      if(lit.size===tokens.length)end(true);
      else note.textContent='点亮所有编号，中央出口就会打开';
      return;
    }
    if(t.kind==='decor'){note.textContent='转动有光线的格子';return}
    if(lit.has(k)){note.textContent='这条光路已点亮';return}
    if(t.kind==='pipe'){
      t.ports=turn(t.ports);t.angle+=90;
      audio.notes([415],.08);
      render(connected().has(corner[k])?'已连通 · 核对中文后点编号':'接通同色光路，再点角落编号');
      return;
    }
    if(!connected().has(i)){note.textContent='还没接通，从中央检查同色光路';return}
    const w=tokens[k];
    if(w!==wordsInOrder[lit.size]){audio.notes([330,277]);note.textContent=w.en+' · '+w.zh+'，再找找';return}
    lit.add(k);audio.notes([494,659,784]);
    render(w.en+' · '+w.zh+'  +100');
  }
  function cancel(){press=null}
  on(grid,'pointerdown',ev=>{
    const b=ev.target.closest('[data-cell]');
    if(!playing||!current()||press||!b||!ev.isPrimary||ev.button!==0)return;
    ev.preventDefault();grid.setPointerCapture(ev.pointerId);
    press={id:ev.pointerId,cell:b};
  });
  on(grid,'pointerup',ev=>{
    if(press?.id!==ev.pointerId)return;
    const b=press.cell;cancel();
    if(document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-cell]')===b)choose(+b.dataset.cell);
  });
  for(const k of ['pointercancel','lostpointercapture'])on(grid,k,ev=>{if(ev.pointerId===press?.id)cancel()});
  grid.addEventListener('touchcancel',cancel,{capture:true,passive:true,signal});
  signal.addEventListener('abort',()=>{clearTimeout(job);cancel()},{once:true});
  function rest(){
    if(!playing||!current())return;
    tick();if(!playing)return;
    clearTimeout(job);cancel();playing=false;
    grid.inert=panel.inert=true;cover.hidden=false;start.textContent='继续探索';
    find('.lumen-cover h2').textContent='已暂停';start.focus({preventScroll:true});
  }
  on(start,'click',()=>{
    if(!current()||playing)return;
    deadline=performance.now()+remaining;playing=true;cover.hidden=true;
    grid.inert=panel.inert=false;tick();move(focus);
  });
  on(find('#arcade-pause'),'click',rest);
  on(sound,'click',()=>{audio.toggle();render()});
  on(window,'blur',rest);on(document,'visibilitychange',()=>{if(document.hidden)rest()});
  on(window,'keydown',ev=>{
    if(!current()||ev.altKey||ev.metaKey||ev.ctrlKey)return;
    if(ev.key.toLowerCase()==='p'){
      ev.preventDefault();if(!ev.repeat){if(playing)rest();else if(start.textContent==='继续探索')start.click()}return;
    }
    if(!playing||press)return;
    if(grid.contains(ev.target)&&['Enter',' '].includes(ev.key)){
      ev.preventDefault();if(!ev.repeat)choose(Number(ev.target.closest('[data-cell]').dataset.cell));return;
    }
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-5,ArrowDown:5}[ev.key];
    if(!delta)return;
    ev.preventDefault();
    const next=focus+delta;if(cells[next]&&Math.abs(next%5-focus%5)<=1)move(next);
  });
  grid.inert=panel.inert=true;clock.textContent=remaining/1000+' 秒';render();
});
