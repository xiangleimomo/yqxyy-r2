// The game runs in the existing paid round / campaign. The canvas stays at 900×600.
Arcade.register('G04', () => {
  'use strict';
  const e = Arcade.start('G04',
    '点画面或按空格放钩。加奖词多得 $150，越重回收越慢。60 秒结束时达标过关。',
    [{key:' ',label:'放钩'},{key:'x',label:'丢弃 ×3'}]);
  const {ctx, canvas} = e, stage = canvas.closest('.stage');
  const audio = ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage, round.abort.signal);
  const find = q => stage.querySelector(q);
  const focus = find('.word-reader-focus'), mission = find('#mission');
  const drop = find('[data-key=x]'), launch = find('[data-key=" "]');
  const pause = find('#arcade-pause');
  const sound = document.createElement('button');
  sound.type = 'button';
  function soundLabel() {
    sound.textContent = audio.enabled ? '声音开' : '声音关';
    sound.setAttribute('aria-pressed', String(audio.enabled));
  }
  soundLabel();
  pause.after(sound);
  on(sound,'click', () => { audio.toggle(); soundLabel(); });
  on(document,'visibilitychange', () => {
    if (document.hidden && e.running && !e.paused && !round.done) pause.click();
  });
  canvas.setAttribute('aria-label','黄金矿工：空格放钩，X 丢弃拉取中的物品，P 暂停或继续');
  for (const button of [drop,launch]) {
    // Pointer input is handled once by Arcade.start; native keyboard clicks have detail 0.
    on(button,'click',event => {
      if (event.detail === 0 && e.running && !e.paused) e.pressed.add(button.dataset.key);
    });
  }
  const meter = document.createElement('progress');
  meter.setAttribute('aria-label','本关金额');
  mission.after(meter);
  function read(word) {
    focus.textContent = word.en + ' · ' + word.zh;
    audio.pronounce(word.en, () => {
      if (focus.textContent === word.en + ' · ' + word.zh) focus.textContent += ' · 暂无本机语音';
    });
  }
  [...stage.querySelectorAll('.word-reader-chip')].forEach((chip,i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = chip.className;
    button.append(...chip.childNodes);
    chip.replaceWith(button);
    on(button,'click', () => read(e.pool[i]));
  });

  let items, angle=.7, length=35, phase='swing', cargo=null, time=60, goal=500;
  let money=0, skips=3, hudKey='', reward=null, dirty=true;
  const tip = () => ({x:450+Math.sin(angle)*length, y:95+Math.cos(angle)*length});
  e.state = {get items(){return items}, get phase(){return phase}, tip};
  function status() {
    const text = '$' + money + '/' + goal + ' · ' + Math.ceil(time) + ' 秒';
    if (hudKey !== text) { hudKey=text; e.hud(text); meter.value=money; }
    const disallow = !cargo || !skips;
    if (drop.disabled !== disallow) drop.disabled = disallow;
    if (launch.disabled !== (phase !== 'swing')) launch.disabled = phase !== 'swing';
  }
  function setup() {
    // Shuffle the slots, not the bank: 18 original weights/words, without stacked labels.
    items = ArcadeRules.shuffle(Array.from({length:18},(_,i) => i)).map((slot,i) => ({
      x:85+146*(slot%6)+Arcade.rand(-6,6),
      y:222+140*Math.floor(slot/6)+Arcade.rand(-12,12),
      r:Arcade.rand(18,32), rock:i%4===0,
      word:e.pool[Math.floor(i*3/4)%e.pool.length]
    }));
    e.nextWord();
    e.mission('加奖词  +$150   ·   '+e.target.en+'  /  '+e.target.zh);
    focus.textContent = '空格或轻触放钩 · 抓住后可丢弃（X）';
    meter.max=goal;
    dirty=true;
    status();
  }
  setup();
  function fire() {
    if (phase !== 'swing') return;
    phase='extend';
    audio.notes([392,294],.1);
  }
  e.tap=fire;
  e.update = dt => {
    time -= dt;
    if (time<=0) {
      if (money<goal) {
        e.end(false,'未达到本关金额目标');
        app.querySelector('.result-banner button')?.focus({preventScroll:true});
        return;
      }
      if (e.level>=e.stageLimit) {
        e.end(true,'本盘淘金完成！');
        app.querySelector('#campaign-next')?.focus({preventScroll:true});
        return;
      }
      e.level++; goal+=300; money=0; time=60; phase='swing'; cargo=null; length=35;
      setup();
    }
    if (e.pressed.has(' ')) fire();
    if (e.pressed.has('x') && cargo && skips>0) {
      drop.textContent='丢弃 ×'+(--skips);
      items=items.filter(i => i!==cargo);
      cargo=null; phase='retract';
      focus.textContent='已丢弃 · 空钩回收中';
      audio.notes([330,220]);
    }
    if (phase==='swing') angle=Math.sin(e.elapsed*1.5)*1.25;
    else if (phase==='extend') {
      length+=360*dt;
      const p=tip();
      cargo=items.find(i => !i.taken && Arcade.dist(i,p)<i.r+8);
      if (cargo) {
        cargo.taken=true; phase='retract'; dirty=true;
        focus.textContent=cargo.rock ? '岩石 · 回收较慢 · $20' : cargo.word.en+' · '+cargo.word.zh;
        audio.notes(cargo.rock ? [196] : [659,784]);
      }
      if (p.x<20 || p.x>880 || p.y>580) phase='retract';
    } else {
      length-=dt*(cargo ? (cargo.rock ? 70 : 150-cargo.r*2) : 410);
      if (length<=35) {
        if (cargo) {
          const bonus = !cargo.rock && cargo.word.en===e.target.en;
          const value=cargo.rock ? 20 : Math.round(cargo.r*5)+(bonus ? 150 : 0);
          money+=value; e.score+=value;
          reward={at:e.elapsed,value};
          focus.textContent=(cargo.rock ? '岩石' : cargo.word.en+' · '+cargo.word.zh)+'   +$'+value+
            (money>=goal ? ' · 已达标，倒计时结束过关' : '');
          audio.notes(bonus ? [523,659,784,1047] : [523,784]);
          items=items.filter(i => i!==cargo); cargo=null;
        }
        length=35; phase='swing';
      }
    }
    status();
  };

  // Cache static facets, type and occlusion shadows; redraw only the rig and moving ore.
  const field=document.createElement('canvas');
  field.width=900; field.height=600;
  const layer=field.getContext('2d'), labels=[];
  function mineral(c,item,x,y) {
    const {r,rock}=item;
    c.save();
    c.translate(x,y);
    const palette=rock ? ['#293d51','#567487','#98b2b7','#c7dbd4','#45616c'] :
      ['#85370f','#db7713','#ffbe34','#fff095','#ff9824'];
    const edge=[[-1,.14],[-.66,-.68],[.08,-1],[.78,-.64],[1,.23],[.44,.83],[-.49,.74]];
    const crown=[[-.5,.09],[-.32,-.34],[.12,-.48],[.53,-.28],[.55,.17],[.24,.43],[-.3,.42]];
    function face(points,fill) {
      c.beginPath();
      points.forEach(([a,b])=>c.lineTo(a*r,b*r));
      c.closePath(); c.fillStyle=fill; c.fill();
      c.lineWidth=.85; c.strokeStyle=fill; c.stroke();
    }
    c.shadowBlur=12; c.shadowOffsetY=5; c.shadowColor='#02121dd9';
    face(edge,palette[0]);
    c.shadowBlur=0; c.shadowOffsetY=0;
    edge.forEach((point,i) => {
      const next=(i+1)%edge.length;
      face([point,edge[next],crown[next],crown[i]],palette[[2,3,2,4,1,0,1][i]]);
      face([point,crown[next],crown[i]],palette[[3,2,4,1,0,1,4][i]]);
    });
    face(crown,palette[2]);
    face([crown[0],crown[1],crown[3]],palette[3]);
    c.restore();
  }
  function drawField() {
    layer.clearRect(0,0,900,600); labels.length=0;
    layer.textAlign='center'; layer.font='bold 23px system-ui';
    for (const item of items) {
      if (item.taken) continue;
      const {x,y,word,rock}=item;
      mineral(layer,item,x,y);
      const text=rock ? '岩石' : word.en;
      const w=Math.min(130,Math.max(68,layer.measureText(text).width+22));
      const line=y+46;
      layer.beginPath(); layer.roundRect(x-w/2,line-25,w,34,11);
      layer.fillStyle='#071f27ec'; layer.fill();
      layer.lineWidth=1.75; layer.strokeStyle=rock ? '#7298a2' : '#d4a65f'; layer.stroke();
      layer.fillStyle=rock ? '#b9d6e2' : '#fff1bf';
      layer.fillText(text,x,line,w-12);
      labels.push({text,x,y:line,word:rock ? null : word},{text,x,y:y+5,word:rock ? null : word});
    }
    dirty=false;
  }
  function rig() {
    const p=tip();
    function line(path,color,width) {
      ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke(path);
    }
    function disk(x,y,r,color) {
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
    }
    ctx.save();
    ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.translate(450,95);
    const cable=new Path2D(); cable.moveTo(0,0); cable.lineTo(p.x-450,p.y-95);
    line(cable,'#201611',7); line(cable,'#fff1b9',3.4);
    ctx.save();
    ctx.rotate(-angle);
    ctx.translate(0,length);
    for (const sign of [-1,1]) {
      ctx.save(); ctx.scale(sign,1);
      const arm=new Path2D(cargo ? 'M0 -8 Q34 -4 30 23 L19 32' : 'M0 -8 Q17 -10 22 8 L17 16');
      line(arm,'#402013',12); line(arm,'#c57b2a',8); line(arm,'#ffdf86',3);
      ctx.restore();
    }
    disk(0,-7,9,'#7c471b'); disk(0,-7,6,'#ffe599');
    ctx.restore();
    const link=new Path2D('M-14 -59 L-14 -5 M14 -59 L14 -5');
    line(link,'#402711',12); line(link,'#c28135',6);
    disk(0,0,29,'#3a2010'); disk(0,0,26,'#e4ad55'); disk(0,0,22,'#694424');
    ctx.rotate(length/20);
    for(let i=0;i<6;i++){
      ctx.rotate(Math.PI/3);
      disk(0,15,4,'#ffd57b');
    }
    disk(0,0,10,'#293c41'); disk(0,0,6,'#82fadc');
    ctx.restore();
    if (cargo) mineral(ctx,cargo,p.x,p.y+15);
  }
  e.draw=() => {
    if (dirty) drawField();
    ctx.clearRect(0,0,900,600);
    ctx.drawImage(field,0,0);
    e.labels=labels;
    rig();
    if (reward && e.elapsed-reward.at<1.2) {
      const age=e.elapsed-reward.at;
      ctx.save();
      ctx.globalAlpha=Math.min(1,(1.2-age)*3);
      ctx.shadowColor='#122632'; ctx.shadowBlur=6;
      e.text('+$'+reward.value,560,108-(stage.classList.contains('kit-lite')?0:age*28),31,'#fff3a9');
      ctx.restore();
    }
  };
});
