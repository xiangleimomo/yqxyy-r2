import assert from 'node:assert/strict';
import {cleanHtml,textParagraphs} from './core.mjs';
export const lemonadePanelProfile='lemonade_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
const shape=[2,4,4,3,3,3,3,3,3,3,3,3,5,3,3,4];
const panels=/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi;
const entries=s=>[...s.matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
const opening=new Map(Object.entries({"C0005181":{"n":1,"readCount":45,"shape":[4,3,3,6,4,4,4,5,3,2,2,4,4,3,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005186":{"n":2,"readCount":46,"shape":[3,3,3,4,3,3,3,5,4,3,3,4,3,3,2,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005187":{"n":3,"readCount":37,"shape":[3,3,3,3,4,3,2,2,3,3,2,3,4,3,2],"sizes":[1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005189":{"n":5,"readCount":42,"shape":[2,2,4,4,4,3,3,3,2,3,3,3,4,3,3,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005190":{"n":6,"readCount":43,"shape":[3,3,4,3,3,4,3,3,4,4,2,3,3,2,3],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005191":{"n":7,"readCount":35,"shape":[3,3,2,3,1,3,2,2,4,3,2,3,4,2,3],"sizes":[1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]}}));

function alignReviewedOpening(m,original,translated){
 const config=opening.get(m.fc_id);
 assert(m.translationProfile===lemonadePanelProfile&&m.seriesId==='little-fox-the-lemonade-detectives-fs0055'&&config&&m.episodeNumber===config.n,'Unexpected reviewed Lemonade opening profile');
 const source=textParagraphs(original),groups=[...translated.matchAll(panels)];
 assert.equal(source.length,config.readCount,'Official opening Read paragraph count changed');
 assert.equal(groups.length,config.shape.length*2,'Official opening panel count changed');
 const en=[],zh=[];
 for(const [i,len] of config.shape.entries()){
  const g=groups[2*i],z=groups[2*i+1];assert(g[1]==='e'&&z[1]==='k','Official opening panel order changed');
  const a=entries(g[2]),b=entries(z[2]);
  if(config.n===6&&i===6){
   const tail='"你在说什么？"吉尔问。';
   assert.equal(b.length,2,'Official episode 6 joined translation changed');
   assert.equal(a[2],'"What are you talking about?" Jill asked.','Official episode 6 speaker anchor changed');
   assert(b[1].endsWith(tail)&&b[1].split(tail).length===2,'Official episode 6 Chinese speaker anchor changed');
   b.splice(1,1,b[1].slice(0,-tail.length).trim(),tail);
  }
  assert.equal(a.length,len,'Official opening English panel changed');assert.equal(b.length,len,'Official opening Chinese panel changed');
  assert(a.every(x=>words(x).length>0)&&b.every(x=>/[\u3400-\u9fff]/u.test(x)),'Official opening subtitle is empty');
  en.push(...a);zh.push(...b);
 }
 assert.deepEqual(en.flatMap(words),source.flatMap(x=>words(x.text)),'Opening English no longer matches official Read');
 let i=0;
 const out=config.sizes.map((size,j)=>{
  const end=i+size,row={id:'p'+(j+1),text:en.slice(i,end).join(' '),translation:zh.slice(i,end).join(' ')};i=end;return row;
 });
 assert.equal(i,en.length,'Opening panel coverage incomplete');
 const corrections=config.n===1?[[21,'她微笑着说：','她咧嘴一笑。'],[22,'给婴儿的','给小孩子玩的'],[32,'祝你新好运','祝你的新生意顺利']]:
  config.n===2?[[37,'从逻辑上想一想.','从逻辑上想一想。'],[44,'一定是消失钱财时在附近的人','一定是钱不见时在附近的人']]:
  config.n===3? [[28,'滑着滑板翻滚到亨利身边','踩着滑板滑到亨利身边']]:
  config.n===5? [[4,"他们在你不注意的时候","她们在你不注意的时候"],[8,"那两个青少年","那两个女孩"],[9,"他们朝这个方向","她们朝这个方向"],[15,"您是说吉尔和阿什莉吗","你是说吉尔和阿什莉吗"],[16,"他们大约在十到十五分钟前经过。他们朝着镇上走了。","她们大约十到十五分钟前从这里经过，往镇上走了。"],[22,"他们可能不在餐厅","她们大概不在哪家餐厅里"],[23,"他们在药店或面包店","她们在药店或面包店"],[29,"化妆品过道","化妆品货架之间的过道"],[30,"他们没有注意到亨利在看他们，因为他们太忙于从货架上抓东西了。","她们忙着从货架上拿东西，没注意到亨利在看她们。"],[41,"那两个是干的","就是她俩干的"],[41,"他们偷了我的钱","她们偷了我的钱"],[42,"朝那边看过来","朝他们这边看过来"],[45,"你在哪里买到钱来买这些东西的？","你们哪来的钱买这么多东西？"],[48,"一秒钟内，他们都没有回答。","一时间，她们谁也没回答。"]]:
  config.n===6? [[2,"他紧随其后追赶那两个女孩，玛吉和科尔紧跟在他后面。","他赶紧追上去，玛吉和科尔紧随其后。"],[3,"是他们干的！","是她俩干的！"],[3,"他们偷了我的钱！我早该知道是他们！","她们偷了我的钱！我早该想到是她们！"],[4,"亨利对她说道。","亨利回头对她说。"],[4,"在我有机会问他们一些问题之前，先不要指责他们偷你的钱。","让我先问她们几句话，你先别认定是她们偷了你的钱。"],[10,"对他们说一些粗鲁的话","对她们说些难听的话"],[13,"艾什莉马上同意道","阿什莉赶紧附和"],[13,"我们把它放回去了","我们这就放回去"],[14,"润唇膏","唇彩"],[24,"我差点忘了","我把这事忘了"],[25,"你从来没有找到那笔钱","你还没找到那笔钱"],[28,"吉尔咬牙切齿，肘撞了她的朋友一下","吉尔压低声音说，还用胳膊肘顶了一下朋友的肋部"],[30,"我们已经同意不使用它","我们已经说好不花那笔钱"],[39,"玛吉盯着他们","玛吉盯着她们"],[42,"艾什莉说道","阿什莉说"]]:
  [[3,"几乎慢跑起来","几乎小跑起来"],[6,"我不知道诺拉为什么会偷你的钱","我在想，诺拉为什么要偷你的钱呢"],[6,"她看起来还太小了","她看着还小，不像会做这种事"],[7,"单独去偷玛吉的柠檬水摊","独自去偷玛吉摊上的钱"],[9,"我在我看的侦探电影里听到的","我在电视上的侦探片里听到的"],[9,"当某人勾结在一起时，意味着他们在一起工作。","说两个人勾结，就是说他们串通好一起干这件事。"],[13,"或许最后只是诺拉一个人做的","也许还真是诺拉一个人干的"],[14,"表现得鬼鬼祟祟和秘密重重","鬼鬼祟祟、神神秘秘的"],[16,"显得有罪","看起来确实有嫌疑"],[17,"他们走到一半，就看到了诺拉正在和另一个女孩交谈和笑闹","从半条街外，他们就看见诺拉正和另一个女孩有说有笑"],[20,"要求别人把钱还给你","就要她还钱"],[25,"像个秘密侦查","就像侦探蹲点监视"],[26,"沿着院子一边的篱笆后面","院子旁边的树篱后面"],[32,"没有看到她们","没有看到他们"],[32,"那个朋友正在采摘蒲公英来编到的皇冠里","她的朋友正摘蒲公英编进自己的花冠"],[35,"这正是玛吉需要听到的","玛吉一听这话，就认定是她干的"],[38,"我很抱歉","对不起"]];
 for(const [j,before,after] of corrections){
  const x=out[j];assert.equal(x.translation.split(before).length,2,'Reviewed opening translation changed');x.translation=x.translation.replace(before,after);
 }
 return out;
}

export function alignReviewedLemonadePanels(m,original,translated){
 if([1,2,3,5,6,7].includes(m?.episodeNumber))return alignReviewedOpening(m,original,translated);
 assert(m.translationProfile===lemonadePanelProfile&&m.seriesId==='little-fox-the-lemonade-detectives-fs0055'&&m.episodeNumber===4&&m.fc_id==='C0005188','Unexpected reviewed Lemonade profile');
 const source=textParagraphs(original);
 assert.equal(source.length,43,'Original Read paragraphs changed');
 const groups=[...translated.matchAll(panels)];
 assert.equal(groups.length,shape.length*2,'Official translation panel count changed');
 const out=shape.map((length,i)=>{
  assert(groups[2*i][1]==='e'&&groups[2*i+1][1]==='k','Official panel order changed');
  const e=entries(groups[2*i][2]),z=entries(groups[2*i+1][2]);
  assert(e.length===length&&z.length===length,'Official sentence pairing changed');
  assert(e.every(x=>words(x).length>0)&&z.every(x=>/[\u3400-\u9fff]/u.test(x)),'Official English/Chinese sentence empty');
  return {id:'p'+(i+1),text:e.join(' '),translation:z.join(' ')};
 });
 assert.deepEqual(out.flatMap(x=>words(x.text)),source.flatMap(x=>words(x.text)),'Official full translation anchors differ from Read');
 // The reviewed skateboarding paragraph misread which object jumped and inverted
 // the observer in one sentence. Correct only the exact same hashed source wording.
 for(const [before,after] of [
  ['从人行道上跳下滑板','踩着滑板跳下人行道'],
  ['他每次看到瑞安动的时候，口袋就会打开','他看到瑞安每动一下，口袋就会张开']
 ]){
  const line=out[6].translation;assert.equal(line.split(before).length,2,'Reviewed translation wording changed');
  out[6].translation=line.replace(before,after);
 }

 return out;
}
