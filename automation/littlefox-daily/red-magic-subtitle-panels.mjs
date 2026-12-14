import assert from 'node:assert/strict';
import {textParagraphs,cleanHtml} from './core.mjs';

export const redMagicPanelProfile='red_magic_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
export function alignApprovedRedMagicPanels(m,org,trans){
 const ep1=m.episodeNumber===1&&m.fc_id==='C0005405', ep2=m.episodeNumber===2&&m.fc_id==='C0005406';
 assert(m.translationProfile===redMagicPanelProfile&&m.seriesId==='little-fox-red-magic-fs0059'&&(ep1||ep2),'Unexpected Red Magic panel profile');
 const shape=ep1?[2,5,1,4,3,3,2,2,2,3,4,2,3,3,3]:[3,2,2,4,2,3,2,4,2,3,2,4,4,3,4,2,2];
 const cells=[...trans.matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
 assert.equal(cells.length,2*shape.length,'Official Red Magic panel count changed');
 const rows=m=>[...m[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
 const result=shape.map((count,i)=>{
  const a=cells[2*i],b=cells[2*i+1];assert(a[1]==='e'&&b[1]==='k','English and Chinese panels are not paired');
  const e=rows(a),z=rows(b);assert(e.length===count&&z.length===1&&/[\u3400-\u9fff]/u.test(z[0]),'Official Red Magic panel layout changed');
  return {id:'panel'+(i+1),text:e.join(' '),translation:z[0]};
 });
 const canonical=textParagraphs(org);assert.equal(canonical.length,ep1?38:44,'Official Red Magic Read layout changed');
 assert.deepEqual(words(result.map(x=>x.text).join(' ')),words(canonical.map(x=>x.text).join(' ')),'Official Red Magic English differs between Read and translation');
 if(ep1)return result;
 // Two explicitly reviewed translation corrections: restore the original
 // English negation and a short action absent from the Chinese paragraph.
 const a=result[12],b=result[16];
 assert(words(a.text).slice(0,9).join(' ')==='i m not the one who should be afraid'&&a.translation.startsWith('"我才是该害怕的人。"'),'First reviewed correction anchors changed');
 a.translation=a.translation.replace('"我才是该害怕的人。"','"该害怕的可不是我。"');
 assert(b.text.includes('Zann jumped back just in time.')&&b.translation.includes('一道火焰劈下，烧焦了他刚才站立的地方。'),'Second reviewed correction anchors changed');
 b.translation=b.translation.replace('一道火焰劈下，烧焦了他刚才站立的地方。','赞及时向后一跳。一道火焰劈下，烧焦了他刚才站立的地方。');
 const ends=[1,2,3,4,5,6,7,8,9,11,12,14,16,17];
 let prev=0;
 return ends.map(i=>{const group=result.slice(prev,i);prev=i;return {id:'panel'+i,text:group.map(x=>x.text).join(' '),translation:group.map(x=>x.translation).join(' ')};});
}
