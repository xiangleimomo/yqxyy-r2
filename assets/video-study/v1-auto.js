window.VSAuto=(function autoFlow(){
 const $=id=>document.getElementById(id);
 let generation=0,run=null;
 const config={repeat:1,delay:1,score:true,replay:true,advance:true};
 function stop(){generation++;const old=run;run=null;old?.stop?.()}
 const sleep=(n)=>new Promise(r=>setTimeout(r,n));
 async function start(rows,from,handlers){if(run){stop();return}const id=++generation;run=handlers;const alive=()=>generation===id&&run===handlers;
 try{for(let k=Math.max(0,from);k<rows.length&&alive();k++){let c=rows[k];handlers.select(c,k);for(let n=0;n<config.repeat&&alive();n++){handlers.status("原声 "+(n+1)+"/"+config.repeat);await handlers.play(c,alive)}if(!alive())break;handlers.status("准备跟读…");await sleep(config.delay*1000);if(!alive())break;handlers.status("正在录音，请跟读");const res=await handlers.capture(c,alive,config.score);if(!alive())break;handlers.result(c,res);if(config.replay&&res.hasAudio)await handlers.replay(alive);if(!alive()||!config.advance)break;await sleep(650)}if(alive())handlers.status("本轮自动跟读完成")}catch(e){if(alive())handlers.status(e.message||"自动跟读暂停")}finally{if(alive())run=null;handlers.finished?.()}}
 return {config,start,stop,active:()=>!!run}
})();
