import assert from 'node:assert/strict';
import {cleanHtml,textParagraphs} from './core.mjs';
export const lemonadePanelProfile='lemonade_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
const shape=[2,4,4,3,3,3,3,3,3,3,3,3,5,3,3,4];
const panels=/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi;
const entries=s=>[...s.matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
export function alignReviewedLemonadePanels(m,original,translated){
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
