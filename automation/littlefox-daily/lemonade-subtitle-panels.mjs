import assert from 'node:assert/strict';
import {cleanHtml,textParagraphs} from './core.mjs';
export const lemonadePanelProfile='lemonade_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
const shape=[2,4,4,3,3,3,3,3,3,3,3,3,5,3,3,4];
const panels=/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi;
const entries=s=>[...s.matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
const opening=new Map(Object.entries({"C0005181":{"n":1,"readCount":45,"shape":[4,3,3,6,4,4,4,5,3,2,2,4,4,3,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005186":{"n":2,"readCount":46,"shape":[3,3,3,4,3,3,3,5,4,3,3,4,3,3,2,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005187":{"n":3,"readCount":37,"shape":[3,3,3,3,4,3,2,2,3,3,2,3,4,3,2],"sizes":[1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005189":{"n":5,"readCount":42,"shape":[2,2,4,4,4,3,3,3,2,3,3,3,4,3,3,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]}}));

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
  [[4,"他们在你不注意的时候","她们在你不注意的时候"],[8,"那两个青少年","那两个女孩"],[9,"他们朝这个方向","她们朝这个方向"],[15,"您是说吉尔和阿什莉吗","你是说吉尔和阿什莉吗"],[16,"他们大约在十到十五分钟前经过。他们朝着镇上走了。","她们大约十到十五分钟前从这里经过，往镇上走了。"],[22,"他们可能不在餐厅","她们大概不在哪家餐厅里"],[23,"他们在药店或面包店","她们在药店或面包店"],[29,"化妆品过道","化妆品货架之间的过道"],[30,"他们没有注意到亨利在看他们，因为他们太忙于从货架上抓东西了。","她们忙着从货架上拿东西，没注意到亨利在看她们。"],[41,"那两个是干的","就是她俩干的"],[41,"他们偷了我的钱","她们偷了我的钱"],[42,"朝那边看过来","朝他们这边看过来"],[45,"你在哪里买到钱来买这些东西的？","你们哪来的钱买这么多东西？"],[48,"一秒钟内，他们都没有回答。","一时间，她们谁也没回答。"]];
 for(const [j,before,after] of corrections){
  const x=out[j];assert.equal(x.translation.split(before).length,2,'Reviewed opening translation changed');x.translation=x.translation.replace(before,after);
 }
 return out;
}

export function alignReviewedLemonadePanels(m,original,translated){
 if([1,2,3,5].includes(m?.episodeNumber))return alignReviewedOpening(m,original,translated);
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
