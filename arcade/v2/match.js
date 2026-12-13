// 7×7 floating orchard. Campaign owns the bank, checkpoint, charge and final score.
Arcade.register('G05', () => {
  'use strict';
  const e=Arcade.start('G05','轻扫或依次点两个相邻果实，横竖连成三个。四连消整行，五连消同词。25 步收集 15 个目标词。',[{key:' ',label:'重排 −50'}]);
  const {canvas,ctx}=e, stage=canvas.closest('.stage');
  const types=e.pool.slice(0,5), N=7, size=900/N, goal=15;
  // The bridge requires four eligible words. Campaign.plan pads every G05 wave
  // to at least three, including the last short wave, using only that episode.
  if(types.length<3){
    stage.textContent='本关至少需要三个不同的课程词，请返回大厅。';
    return;
  }
  const row=i=>Math.floor(i/N), col=i=>i%N, index=(r,c)=>r*N+c;
  const board=Array.from({length:N},()=>Array(N).fill(0));
  const at=i=>board[row(i)][col(i)], roll=()=>Math.floor(Math.random()*types.length);
  let special=new Map(), moves=25, collected=0, selected=-1, cursor=-1, touch=null, phase=null;
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const find=q=>stage.querySelector(q), reader=find('.word-reader-focus');
  const mix=find('[data-key=" "]'), pause=find('#arcade-pause');
  mix.disabled=true;
  on(find('#arcade-start'),'click',()=>{mix.disabled=false});
  const sound=document.createElement('button');
  sound.type='button';pause.after(sound);
  function soundLabel(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  soundLabel();
  on(sound,'click',()=>{audio.toggle();soundLabel()});
  on(mix,'click',ev=>{if(!ev.detail&&e.running&&!e.paused)e.pressed.add(' ')});
  on(document,'visibilitychange',()=>{if(document.hidden&&e.running&&!e.paused&&!round.done)pause.click()});
  canvas.height=900;
  canvas.setAttribute('aria-label','单词消消乐。方向键移动，回车选择相邻格，空格重排扣 50 分，P 暂停。');
  const meter=document.createElement('progress');
  meter.max=goal;meter.setAttribute('aria-label','已收集目标词');find('#mission').after(meter);
  const colors=['#68e6bb','#ffd265','#78c9ff','#ff98b1','#c6a6ff'];
  [...stage.querySelectorAll('.word-reader-chip')].forEach((chip,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className=chip.className;
    button.style.setProperty('--fruit',colors[i]);
    button.append(...chip.childNodes);chip.replaceWith(button);
    on(button,'click',()=>{
      const word=types[i], label=word.en+' · '+word.zh;
      reader.textContent=label;
      audio.pronounce(word.en,()=>{if(reader.textContent===label)reader.textContent+=' · 暂无本机语音'});
    });
  });

  function swap(a,b){
    const v=at(a),left=special.get(a),right=special.get(b);
    board[row(a)][col(a)]=at(b);board[row(b)][col(b)]=v;
    special.delete(a);special.delete(b);
    if(left)special.set(b,left);
    if(right)special.set(a,right);
  }
  function possible(){
    for(let i=0;i<N*N;i++){
      for(const j of [i+1,i+N]){
        if(j>=N*N || (j===i+1 && col(j)===0))continue;
        swap(i,j);const yes=Arcade.matches(board).length;swap(i,j);
        if(yes)return true;
      }
    }
    return false;
  }
  function fresh(){
    selected=-1;special.clear();
    for(let attempt=0;attempt<12;attempt++){
      for(let r=0;r<N;r++)for(let c=0;c<N;c++){
        const choices=types.map((_,i)=>i).filter(v=>
          !(c>1 && board[r][c-1]===v && board[r][c-2]===v) &&
          !(r>1 && board[r-1][c]===v && board[r-2][c]===v));
        board[r][c]=Arcade.pick(choices);
      }
      if(possible())return;
    }
    // Deterministic, match-free fallback with a guaranteed swap across row 0.
    for(let r=0;r<N;r++)for(let c=0;c<N;c++)board[r][c]=(r+c)%types.length;
    board[0][2]=0;board[1][1]=0;
  }
  function hud(){
    e.hud('剩余 '+moves+' 步 · 目标 '+collected+'/'+goal);
    e.mission('收集 '+types[0].en+' · '+types[0].zh);
    meter.value=collected;
  }
  // Advance effects using the round clock, so pausing freezes both gravity and scoring.
  function animate(kind,seconds,data,done){
    mix.disabled=true;
    phase={kind,...data,age:0,duration:stage.classList.contains('kit-lite') ? .016 : seconds,done};
  }
  function idle(){phase=null;mix.disabled=false}
  function reward(matches){
    for(const i of matches){
      for(const step of [1,N]){
        const run=[i];
        for(let j=i+step;j<N*N && (step===N||row(j)===row(i)) && at(j)===at(i);j+=step)run.push(j);
        if(run.length>=4)return {i:run[Math.floor(run.length/2)],type:run.length>=5?'burst':'row'};
      }
    }
  }
  function resolve(depth=1){
    const matches=Arcade.matches(board);
    if(!matches.length){
      idle();
      if(collected>=goal || !moves){
        const win=collected>=goal;
        e.end(win,win?'完成收集！':'步数用完，再挑战一次！');
        app.querySelector('#campaign-next, .result-banner button')?.focus({preventScroll:true});
      }else if(!possible()){
        fresh();reader.textContent='没有可交换组合，已免费重排';
      }
      return;
    }
    const clear=new Set(matches), earned=depth===1?reward(matches):null;
    for(const i of matches){
      if(special.get(i)==='row')for(let c=0;c<N;c++)clear.add(index(row(i),c));
      if(special.get(i)==='burst')for(let j=0;j<N*N;j++)if(at(j)===at(i))clear.add(j);
    }
    for(const i of clear)if(at(i)===0)collected++;
    const points=clear.size*10*depth;
    e.score+=points;hud();
    reader.textContent=(depth>1?depth+' 次连消 · ':'')+'消除 '+clear.size+' 个 · +'+points+
      (earned?(earned.type==='row'?' · 整行果实':' · 同词果实'):'');
    audio.notes([523,659,784].map(n=>n*(1+.07*Math.min(depth-1,5))));
    animate('clear',.15,{clear},()=>{
      const from=new Map(),survivors=new Map();
      for(let c=0;c<N;c++){
        let dest=N-1;
        for(let r=N-1;r>=0;r--){
          const source=index(r,c);
          if(clear.has(source))continue;
          const target=index(dest,c);
          board[dest][c]=board[r][c];
          if(special.has(source))survivors.set(target,special.get(source));
          from.set(target,r-dest);dest--;
        }
        for(let r=0;r<=dest;r++){
          board[r][c]=roll();
          from.set(index(r,c),-dest-1);
        }
      }
      special=survivors;
      if(earned)special.set(earned.i,earned.type);
      animate('fall',.18,{from},()=>resolve(depth+1));
    });
  }
  function exchange(a,b){
    selected=-1;
    animate('swap',.14,{a,b},()=>{
      swap(a,b);
      if(!Arcade.matches(board).length){
        audio.notes([330,277]);
        reader.textContent='未连成三个，退回原位 · 不扣步数';
        animate('swap',.15,{a,b},()=>{swap(a,b);idle()});
      }else{
        moves--;resolve();
      }
    });
  }
  function describe(i){
    const word=types[at(i)];
    reader.textContent=word.en+' · '+word.zh+
      (special.has(i)?(special.get(i)==='row'?' · 整行':' · 同词'):'');
  }
  function choose(i){
    if(phase || !moves || i<0)return;
    if(selected===i){selected=-1;return}
    if(selected>=0 && Math.abs(row(selected)-row(i))+Math.abs(col(selected)-col(i))===1){
      exchange(selected,i);
    }else{
      selected=i;describe(i);audio.notes([440],.08);
    }
  }
  // Arcade.start reports normalized 900×600 input even on this square board.
  const cell=p=>p.x<0||p.x>=900||p.y<0||p.y>=600?-1:index(Math.floor(p.y*N/600),Math.floor(p.x*N/900));
  e.tap=(p,event)=>{
    if(phase || touch || cell(p)<0)return;
    cursor=-1;touch={i:cell(p),x:p.x,y:p.y,id:event?.pointerId};
    describe(touch.i);
  };
  e.release=(p,event)=>{
    if(!touch || event?.pointerId!==touch.id)return;
    const {i,x,y}=touch;touch=null;
    if(phase)return;
    const dx=(p.x-x)*N/900,dy=(p.y-y)*N/600;
    if(Math.max(Math.abs(dx),Math.abs(dy))<.36){choose(i);return}
    const horizontal=Math.abs(dx)>Math.abs(dy);
    const r=row(i)+(horizontal?0:Math.sign(dy)),c=col(i)+(horizontal?Math.sign(dx):0);
    if(r>=0&&c>=0&&r<N&&c<N)exchange(i,index(r,c));
  };
  on(canvas,'pointercancel',()=>{touch=null});
  on(window,'blur',()=>{touch=null});
  on(pause,'click',()=>{touch=null});
  on(window,'keydown',event=>{if(event.key.toLowerCase()==='p')touch=null});
  e.update=dt=>{
    if(phase){
      phase.age+=dt;
      if(phase.age>=phase.duration)phase.done();
      return;
    }
    if(e.pressed.has(' ')){
      touch=null;fresh();revision++;e.score=Math.max(0,e.score-50);hud();
      reader.textContent='重新排列 · 最多扣 50 分';
      return;
    }
    for(const [key,dr,dc] of [['ArrowUp',-1,0],['ArrowDown',1,0],['ArrowLeft',0,-1],['ArrowRight',0,1]]){
      if(!e.pressed.has(key))continue;
      cursor=cursor<0?0:index(Arcade.clamp(row(cursor)+dr,0,6),Arcade.clamp(col(cursor)+dc,0,6));
      describe(cursor);
    }
    if(e.pressed.has('Enter')){if(cursor<0)cursor=0;choose(cursor)}
  };
  fresh();hud();
  reader.textContent='轻扫交换 · 方向键移动，回车选取';
  e.state={get board(){return board},get moves(){return moves},get collected(){return collected},
    get busy(){return !!phase},get special(){return new Map(special)}};

  // Five original glass fruits, each with a distinct silhouette for non-colour cues.
  // Cache the shaped glass, leaf highlights and complete spelling once per word.
  function makeFruit(word,k){
    const sprite=document.createElement('canvas');sprite.width=sprite.height=156;
    const g=sprite.getContext('2d');g.scale(1.3,1.3);
    const inks=['#145454','#a04608','#234998','#a52655','#6a3199'];
    const paths=[
      'M60 18 C8 -4 1 51 26 71 Q44 82 60 75 Q76 82 94 71 C119 51 112 -4 60 18Z',
      'M60 11 C125 10 116 81 60 81 C4 81 -5 10 60 11Z',
      'M60 7 Q68 7 93 29 C121 59 88 80 60 80 C32 80 -1 59 27 29 Q52 7 60 7Z',
      'M60 22 C18 -15 -13 44 60 81 C133 44 102 -15 60 22Z',
      'M60 6 L80 21 L108 27 L96 52 L94 75 L60 69 L26 75 L24 52 L12 27 L40 21Z'];
    const fruit=new Path2D(paths[k]);
    g.fillStyle='#102338b8';g.beginPath();g.roundRect(3,4,114,113,18);g.fill();
    g.strokeStyle='#d9f4ff55';g.lineWidth=1.4;g.stroke();
    const glass=g.createRadialGradient(42,22,3,59,43,59);
    glass.addColorStop(0,'#fffee0');glass.addColorStop(.29,colors[k]);
    glass.addColorStop(.77,inks[k]);glass.addColorStop(.93,colors[k]);glass.addColorStop(1,'#fff7c7');
    g.fillStyle=glass;g.shadowColor='#010b27';g.shadowBlur=7;g.shadowOffsetY=3;g.fill(fruit);
    g.shadowBlur=0;g.shadowOffsetY=0;g.lineWidth=1.8;g.strokeStyle=colors[k];g.stroke(fruit);
    g.save();g.clip(fruit);
    g.fillStyle='#ffffffad';g.beginPath();g.ellipse(38,29,13,5,-.55,0,7);g.fill();
    g.fillStyle='#fffef1';g.beginPath();g.arc(54,24,3,0,7);g.fill();
    g.strokeStyle=colors[k];g.lineWidth=3;g.stroke(new Path2D('M40 61 Q63 81 88 52'));g.restore();
    const leaf=new Path2D('M58 20 Q64 1 88 6 Q76 22 58 20');
    const green=g.createLinearGradient(65,6,72,21);
    green.addColorStop(0,'#f7ef98');green.addColorStop(1,'#289786');
    g.fillStyle=green;g.fill(leaf);g.strokeStyle='#214e50';g.lineWidth=1;g.stroke(leaf);
    g.fillStyle='#fffdf1';g.textAlign='center';g.font='700 28px system-ui';
    if(g.measureText(word.en).width>155){
      const mid=Math.ceil(word.en.length/2);
      g.font='700 22px system-ui';g.fillText(word.en.slice(0,mid),60,89,103);
      g.fillText(word.en.slice(mid),60,111,103);
    }else g.fillText(word.en,60,104,105);
    return sprite;
  }
  const sprites=types.map(makeFruit);
  // An idle board can remain composited instead of repainting 49 textures per frame.
  let painted='',revision=0;
  e.shouldDraw=()=>{
    const key=[selected,cursor,touch?.i,revision].join(':');
    if(phase){painted='';return !e.paused}
    if(key===painted)return false;
    painted=key;return true;
  };
  e.draw=()=>{
    ctx.clearRect(0,0,900,900);
    ctx.fillStyle='#14274690';ctx.fillRect(0,0,900,900);
    const t=phase?Math.min(1,phase.age/phase.duration):0;
    const ease=t*t*(3-2*t);
    e.labels.length=0;
    for(let i=0;i<N*N;i++){
      let x=col(i),y=row(i),scale=1;
      if(phase?.kind==='swap' && (i===phase.a||i===phase.b)){
        const j=i===phase.a?phase.b:phase.a;
        x+=(col(j)-x)*ease;y+=(row(j)-y)*ease;
        scale=1-.12*Math.sin(Math.PI*t);
      }else if(phase?.kind==='clear'&&phase.clear.has(i))scale=1-ease;
      else if(phase?.kind==='fall')y+=phase.from.get(i)*(1-ease);
      const word=types[at(i)];
      ctx.save();ctx.translate((x+.5)*size,(y+.5)*size);ctx.scale(scale,scale);
      ctx.drawImage(sprites[at(i)],-size/2,-size/2,size,size);
      if(i===selected || i===cursor || i===touch?.i){
        ctx.beginPath();ctx.roundRect(-60,-60,120,120,18);ctx.lineWidth=5;
        ctx.strokeStyle=i===selected?'#ffcf68':'#f3ffff';ctx.stroke();
      }
      if(special.has(i)){
        ctx.fillStyle='#fff0a3';ctx.beginPath();ctx.arc(36,-35,19,0,7);ctx.fill();
        e.text(special.get(i)==='row'?'行':'同',36,-26,25,'#683c14');
      }
      ctx.restore();
      e.labels.push({text:word.en,word,x:(x+.5)*900/N,y:(y+.5)*600/N+5});
    }
  };
});
