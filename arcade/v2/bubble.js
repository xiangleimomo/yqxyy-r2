// G07 • Coral Glass. Coordinates, scoring and six-neighbour grid live in the
// original 900×600 world; the viewport crops the empty horizontal margins.
Arcade.register('G07', () => {
  'use strict';
  const e=Arcade.start('G07','拖动瞄准，松手发射。三个同词相连就能消除，悬空泡泡一并掉落。每发射五次，泡泡整体下移。',[{key:' ',label:'发射'},{key:'x',label:'换球'}]);
  const {canvas,ctx}=e, stage=canvas.closest('.stage');
  const pool=e.pool.slice(0,4);
  if(pool.length<4){stage.textContent='本关需要四个不同的本课单词，请返回大厅。';return}
  const find=q=>stage.querySelector(q), pause=find('#arcade-pause');
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const R=23, cols=13, ox=138, oy=45, dx=48, dy=41, left=ox-R, right=ox+(cols-1)*dx+24+R;
  const start={x:450,y:552}, cells=new Map(), colors=['#ffd16c','#65f6c6','#7abeff','#ff97c4'];
  let ball=null, angle=-Math.PI/2, current=0, next=1, shots=0, drop=0;
  let drag=null, effects=[], dirty=true, stepAt=-1;
  const key=(r,c)=>r+','+c;
  const xy=(r,c)=>({x:ox+c*dx+(r%2)*24,y:oy+r*dy+drop});
  function neighbors(r,c){
    const off=r%2?1:-1;
    return [[r,c-1],[r,c+1],[r-1,c],[r-1,c+off],[r+1,c],[r+1,c+off]]
      .filter(([a,b])=>a>=0 && b>=0 && b<cols);
  }
  for(let r=0;r<5;r++)for(let c=0;c<cols;c++)cells.set(key(r,c),{r,c,color:(r*cols+c)%4});
  const normalizeX=x=>(x-105)*900/690;
  const toWorld=p=>({x:105+p.x*690/900,y:p.y});
  const ratio=lite()?1:2;
  canvas.width=690*ratio;canvas.height=600*ratio;
  canvas.setAttribute('aria-label','泡泡龙。左右键瞄准，空格发射，X 换球，P 暂停。拖动松手发射，移出棋盘取消。');
  const reader=find('.word-reader-focus'), mission=find('#mission'), launch=find('[data-key=" "]');
  const sound=document.createElement('button');
  sound.type='button';pause.after(sound);
  function soundLabel(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  soundLabel();
  on(sound,'click',()=>{audio.toggle();soundLabel()});
  for(const control of [launch,find('[data-key=x]')]){
    on(control,'click',event=>{
      if(!event.detail&&e.running&&!e.paused)e.pressed.add(control.dataset.key);
    });
  }
  function cancel(){drag=null;dirty=true}
  on(canvas,'pointercancel',cancel);on(window,'blur',cancel);on(pause,'click',cancel);
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')cancel()});
  on(document,'visibilitychange',()=>{if(document.hidden&&e.running&&!e.paused&&!round.done)pause.click()});
  on(find('#arcade-start'),'click',()=>{e.pressed.clear();dirty=true});
  const mark=i=>'ABCD'[i];
  const chips=[...stage.querySelectorAll('.word-reader-chip')].map((chip,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className=chip.className;
    button.style.setProperty('--pearl',colors[i]);
    const badge=document.createElement('b');badge.textContent=mark(i);
    button.append(badge,...chip.childNodes);chip.replaceWith(button);
    on(button,'click',()=>{
      const label=pool[i].en+' · '+pool[i].zh;
      reader.textContent=label;
      audio.pronounce(pool[i].en,()=>{if(reader.textContent===label)reader.textContent+=' · 暂无本机语音'});
    });
    return button;
  });
  function hud(){
    const until=5-shots%5;
    e.hud('剩 '+cells.size+' 颗 · '+until+' 发后下移');
    mission.replaceChildren();
    for(const [name,i] of [['当前',current],['下一颗',next]]){
      const tag=document.createElement('span');
      tag.style.color=colors[i];tag.textContent=name+'  '+mark(i)+' · '+pool[i].en;
      mission.append(tag);
    }
    chips.forEach((chip,i)=>chip.classList.toggle('bubble-now',i===current));
    launch.disabled=!!ball;
    dirty=true;
  }
  reader.textContent='可借两侧反弹 · 点词条听发音';
  function connected(seeds,match){
    const visited=new Set(), queue=seeds.slice();
    while(queue.length){
      const cell=queue.pop(), id=key(cell.r,cell.c);
      if(visited.has(id))continue;
      visited.add(id);
      for(const pos of neighbors(cell.r,cell.c)){
        const other=cells.get(key(...pos));
        if(other&&match(other)&&!visited.has(key(...pos)))queue.push(other);
      }
    }
    return visited;
  }
  function remove(id,fall){
    const cell=cells.get(id);
    if(!lite() && effects.length<32)effects.push({...xy(cell.r,cell.c),at:e.elapsed,fall,color:cell.color});
    cells.delete(id);
  }
  function settle(win){
    e.end(win,win?'泡泡全部清空！':'泡泡到达底线！');
    app.querySelector('#campaign-next,.result-banner button')?.focus({preventScroll:true});
  }
  function attach(){
    const openings=new Map();
    function offer(r,c){
      const id=key(r,c);
      if(!cells.has(id)&&!openings.has(id))openings.set(id,{r,c,distance:Arcade.dist(xy(r,c),ball)});
    }
    for(let c=0;c<cols;c++)offer(0,c);
    for(const cell of cells.values())for(const pos of neighbors(cell.r,cell.c))offer(...pos);
    const position=[...openings.values()].sort((a,b)=>a.distance-b.distance)[0];
    if(!position){settle(false);return}
    const {r,c}=position, color=ball.color;
    const cell={r,c,color};cells.set(key(r,c),cell);
    ball=null;shots++;
    const cluster=connected([cell],other=>other.color===color);
    let delta=0;
    if(cluster.size>=3){
      for(const id of cluster)remove(id,false);
      delta=cluster.size*20;
      const anchored=connected([...cells.values()].filter(v=>v.r===0),()=>true);
      for(const id of cells.keys())if(!anchored.has(id)){remove(id,true);delta+=30}
      e.score+=delta;
      audio.notes([523,659,784]);
    }else audio.notes([330],.09);
    reader.textContent=pool[color].en+' · '+pool[color].zh+(delta?'  +'+delta:'');
    if(shots%5===0){drop+=25;stepAt=e.elapsed}
    if(!cells.size){settle(true);return}
    if([...cells.values()].some(v=>xy(v.r,v.c).y>482)){settle(false);return}
    hud();
  }
  // Use the same speed and collision threshold for the preview and the live ball.
  function advance(p,dt){
    p.x+=p.vx*dt;p.y+=p.vy*dt;
    if(p.x<left||p.x>right){p.vx*=-1;p.x=Arcade.clamp(p.x,left,right)}
    if(p.y<=oy+drop)return true;
    for(const cell of cells.values())if(Arcade.dist(xy(cell.r,cell.c),p)<R*2-1)return true;
    return false;
  }
  const pearl=()=>({...start,vx:Math.cos(angle)*540,vy:Math.sin(angle)*540,color:current});
  function shoot(){
    if(ball)return;
    ball=pearl();current=next;next=Math.floor(Math.random()*4);
    hud();audio.notes([440,587],.1);
  }
  const clampAngle=a=>Arcade.clamp(a,-Math.PI+.18,-.18);
  function aim(p){
    const w=toWorld(p);
    if(w.y>=start.y)return;
    angle=clampAngle(Math.atan2(w.y-start.y,w.x-start.x));dirty=true;
  }
  e.tap=(p,event)=>{
    if(ball||drag||p.y>=start.y)return;
    drag={id:event?.pointerId};aim(p);
  };
  e.move=p=>{if(!ball)aim(p)};
  e.release=(p,event)=>{
    if(!drag||event?.pointerId!==drag.id)return;
    cancel();
    if(p.x<0||p.x>900||p.y<0||p.y>=start.y)return;
    aim(p);shoot();
  };
  e.update=dt=>{
    if(e.keys.has('ArrowLeft')||e.keys.has('ArrowRight')){
      angle=clampAngle(angle+dt*1.7*(Number(e.keys.has('ArrowRight'))-Number(e.keys.has('ArrowLeft'))));
      dirty=true;
    }
    if(e.pressed.has(' ')){cancel();shoot()}
    if(e.pressed.has('x')){[current,next]=[next,current];hud();audio.notes([392,523],.1)}
    if(ball&&advance(ball,dt))attach();
  };
  e.state={cells,get ball(){return ball},get shots(){return shots},get drop(){return drop},
    get angle(){return angle},get current(){return current},get next(){return next}};

  // Pre-render the refractive rim, occlusion, caustic and type of each pearl.
  function texture(i,compact){
    const tile=document.createElement('canvas');
    tile.width=tile.height=112;
    const g=tile.getContext('2d'), shade=['#9d470e','#066552','#174e9f','#97385d'][i];
    const fill=g.createRadialGradient(48,44,3,56,56,50);
    for(const [t,c] of [[0,'#ffffff'],[.45,colors[i]],[.77,colors[i]],[.91,shade],[1,colors[i]]])fill.addColorStop(t,c);
    g.fillStyle=fill;g.beginPath();g.arc(56,56,50,0,Math.PI*2);g.fill();
    g.strokeStyle='#e4fdffbd';g.lineWidth=2;g.stroke();
    const shine=g.createLinearGradient(0,8,0,43);shine.addColorStop(0,'#ffffffed');shine.addColorStop(1,'#ffffff00');
    g.fillStyle=shine;g.beginPath();g.ellipse(48,28,30,14,-.33,0,Math.PI*2);g.fill();
    g.lineCap='round';g.lineWidth=4;g.strokeStyle='#ffffffdc';
    g.beginPath();g.arc(56,56,42,3.82,4.47);g.stroke();
    g.lineWidth=3;g.strokeStyle='#f2fbffc9';g.beginPath();g.arc(56,56,42,.32,1.47);g.stroke();
    const label=compact?mark(i):pool[i].en;
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#062038';
    if(label.length>7){
      const mid=Math.ceil(label.length/2);g.font='800 23px system-ui';
      g.fillText(label.slice(0,mid),56,47,74);g.fillText(label.slice(mid),56,70,74);
    }else{
      g.font=compact?'900 54px system-ui':'800 31px system-ui';
      g.fillText(label,56,59,86);
    }
    return tile;
  }
  const full=pool.map((_,i)=>texture(i,false)), small=pool.map((_,i)=>texture(i,true));
  let compact=false;
  const resize=new ResizeObserver(()=>{
    compact=canvas.clientWidth<530;
    dirty=true;
  });
  resize.observe(canvas);
  round.abort.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  function drawPearl(p,i,r=R){
    const d=r*2.18;
    ctx.drawImage((compact?small:full)[i],p.x-d/2,p.y-d/2,d,d);
    e.labels.push({text:pool[i].en,word:pool[i],x:normalizeX(p.x),y:p.y+5});
  }
  function aimLine(){
    const ghost=pearl();
    ctx.save();ctx.beginPath();ctx.moveTo(start.x,start.y);
    for(let j=0;j<370;j++){
      const hit=advance(ghost,1/60);
      ctx.lineTo(ghost.x,ghost.y);
      if(hit)break;
    }
    ctx.lineCap='round';ctx.setLineDash([1,13]);ctx.lineWidth=4;
    ctx.strokeStyle=colors[current];ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(ghost.x,ghost.y,R-1,0,Math.PI*2);
    ctx.strokeStyle='#eeffffbd';ctx.lineWidth=2;ctx.stroke();ctx.restore();
  }
  function housing(){
    ctx.save();
    const gloss=ctx.createLinearGradient(-30,-30,30,30);
    ['#724320','#ffeda6','#a05b2c','#ffe5a9','#643619'].forEach((c,i)=>gloss.addColorStop(i/4,c));
    ctx.translate(start.x,start.y);
    ctx.rotate(angle);
    ctx.beginPath();ctx.roundRect(0,-15,50,30,10);
    ctx.fillStyle=gloss;ctx.fill();ctx.fillStyle='#164150';ctx.fillRect(30,-14,5,28);
    ctx.beginPath();ctx.arc(0,0,32,0,Math.PI*2);ctx.fillStyle='#062030';ctx.fill();
    ctx.strokeStyle=gloss;ctx.lineWidth=6;ctx.stroke();
    ctx.restore();
  }
  e.shouldDraw=()=>dirty||(!e.paused&&(!!ball||effects.length>0||e.elapsed-stepAt<.2));
  e.draw=()=>{
    ctx.save();ctx.setTransform(ratio,0,0,ratio,-105*ratio,0);
    ctx.clearRect(105,0,690,600);e.labels.length=0;dirty=false;
    ctx.fillStyle='#001a2e55';ctx.fillRect(left,0,right-left,504);
    const lift=lite()?0:25*Math.max(0,1-(e.elapsed-stepAt)/.18);
    ctx.fillStyle='#78fbef55';ctx.fillRect(left,14+drop-lift,right-left,3);
    ctx.fillStyle='#f3aa8c';ctx.fillRect(left,507,right-left,2);
    for(const x of [left,right]){
      ctx.fillStyle='#a5f3ffaf';ctx.fillRect(x-2,16,3,490);
    }
    for(const cell of cells.values()){
      const p=xy(cell.r,cell.c);p.y-=lift;
      drawPearl(p,cell.color);
    }
    effects=effects.filter(f=>{
      const t=(e.elapsed-f.at)/(f.fall ? .52 : .3);
      if(t>=1)return false;
      ctx.save();ctx.globalAlpha=1-t;
      if(f.fall)ctx.drawImage(small[f.color],f.x-R,f.y-R+t*t*240,R*2,R*2);
      else{
        ctx.strokeStyle=colors[f.color];ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(f.x,f.y,R*(.7+t),0,Math.PI*2);ctx.stroke();
      }
      ctx.restore();return true;
    });
    if(!ball)aimLine();
    housing();
    drawPearl(start,current);
    drawPearl({x:525,y:555},next,17);
    if(ball)drawPearl(ball,ball.color);
    ctx.restore();
  };
  hud();
});
