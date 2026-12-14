import assert from 'node:assert/strict';
import {textParagraphs,cleanHtml} from './core.mjs';

export const redMagicPanelProfile='red_magic_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
export function alignApprovedRedMagicPanels(m,org,trans){
 assert(m.translationProfile===redMagicPanelProfile&&m.seriesId==='little-fox-red-magic-fs0059'&&m.episodeNumber===1&&m.fc_id==='C0005405','Unexpected Red Magic panel profile');
 const shape=[2,5,1,4,3,3,2,2,2,3,4,2,3,3,3];
 const cells=[...trans.matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
 assert.equal(cells.length,2*shape.length,'Official Red Magic panel count changed');
 const rows=m=>[...m[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
 const result=shape.map((count,i)=>{
  const a=cells[2*i],b=cells[2*i+1];assert(a[1]==='e'&&b[1]==='k','English and Chinese panels are not paired');
  const e=rows(a),z=rows(b);assert(e.length===count&&z.length===1&&/[\u3400-\u9fff]/u.test(z[0]),'Official Red Magic panel layout changed');
  return {id:'panel'+(i+1),text:e.join(' '),translation:z[0]};
 });
 const canonical=textParagraphs(org);assert.equal(canonical.length,38,'Official Red Magic Read layout changed');
 assert.deepEqual(words(result.map(x=>x.text).join(' ')),words(canonical.map(x=>x.text).join(' ')),'Official Red Magic English differs between Read and translation');
 return result;
}
