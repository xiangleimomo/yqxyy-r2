/* Classic mechanics, shared round lifecycle, keyboard and touch controls. */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let round=null;
function stopRound(){if(round){round.abort.abort();round.jobs.forEach(clearTimeout);cancelAnimationFrame(round.frame);round=null}}
function beginRound(id){stopRound();round={id,abort:new AbortController(),jobs:[],frame:0,done:false,start:performance.now()};return round}
function on(target,event,fn){target.addEventListener(event,fn,{signal:round.abort.signal})}
function later(fn,ms){let r=round;const t=setTimeout(()=>{if(round===r&&!r.done)fn()},ms);r.jobs.push(t);return t}
function updateScore(text){document.querySelector('#score').textContent=text}
const oldHall=hall;
hall=function(){stopRound();oldHall()};
const oldScores=scorePage;
scorePage=function(){stopRound();oldScores()};
shell=function(id,title,content,help){app.innerHTML=`<div class="round-toolbar"><button onclick="hall()">← 大厅</button><button onclick="play('${id}')">重新开始</button><button onclick="wordPage()">更换词库</button></div><div class="layout"><section class="panel play-panel"><div class="gamebar"><span>${id} · ${title}</span><strong id="score">准备就绪</strong></div><div class="stage">${content}</div></section><aside class="panel side"><h3>玩法说明</h3><p>${help}</p><p>词库：${words.length} 个词</p></aside></div>`};
finish=function(id,score,message){if(!round||round.done)return;round.done=true;round.jobs.forEach(clearTimeout);cancelAnimationFrame(round.frame);saveScore(id,score);const box=document.createElement('div');box.className='result-banner';box.setAttribute('role','status');box.innerHTML=`<h2>${esc(message)}</h2><p>得分 ${score} · 用时 ${Math.round((performance.now()-round.start)/1000)} 秒</p><button class="primary" onclick="play('${id}')">再来一局</button> <button onclick="hall()">返回大厅</button>`;document.querySelector('.stage').append(box)};
play=function(id){if(!games.some(g=>g[0]===id&&g[4]))return;beginRound(id);({G02:crossword,G03:memory,G06:wordSearch,G19:catchGame})[id]()};
function memory(){
  ArcadeMemory(ArcadeRules.shuffle(ArcadeRules.normalize(words)).slice(0,8));
}
function wordSearch(){ArcadeWordSearch(ArcadeRules.search(words));}
function crossword(){ArcadeCrossword(ArcadeRules.crossword(words));}
function catchGame(){ArcadeKit.playCatch()}
wordPage=function(){stopRound();app.innerHTML=`<h1>词库</h1><div class="panel"><p>每行输入“英文,中文”。支持 2–16 个英文字母的单词，至少 4 个不同的词。</p><textarea id="words" spellcheck="false">${esc(words.map(w=>w.en+','+w.zh).join('\n'))}</textarea><p><button class="primary" id="save">保存词库</button> <span id="msg" role="status"></span></p><p class="muted">填字网格会选取能相互交叉的词。找词每盘最多 8 个，翻牌每盘最多 8 对。</p></div>`;document.querySelector('#save').onclick=()=>{const lines=document.querySelector('#words').value.trim().split(/\r?\n/),parsed=[];for(let i=0;i<lines.length;i++){let [en,...zh]=lines[i].split(/[,，]/);en=en.trim();let meaning=zh.join(',').trim();if(!/^[a-z]{2,16}$/i.test(en)||!meaning){document.querySelector('#msg').textContent=`第 ${i+1} 行格式不正确，请填写 2–16 个英文字母和中文意思。`;return}parsed.push({en:en.toLowerCase(),zh:meaning})}let clean=ArcadeRules.normalize(parsed);if(clean.length<4){document.querySelector('#msg').textContent='至少需要 4 个不同的有效单词。';return}words=clean.map(w=>({...w,en:w.en.toLowerCase()}));localStorage.arcadeWords=JSON.stringify(words);document.querySelector('#msg').textContent=`已保存 ${words.length} 个词。`}};
