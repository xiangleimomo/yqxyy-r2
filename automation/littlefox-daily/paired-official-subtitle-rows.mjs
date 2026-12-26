import assert from 'node:assert/strict';
import {cleanHtml,textParagraphs} from './core.mjs';

// Explicit opt-in only. The approved manifest still binds C-ID, EN VTT,
// official row hash, reviewed cut map and both output hashes.
export const pairedOfficialRowsProfile='paired_official_subtitle_rows_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
const flat=xs=>xs.flatMap(words);
const residue=/[<>\r\n]|\[n3?@|\[[iges]@|@[iges]\]/i;
export const mergedOfficialPanelsProfile='merged_official_subtitle_panels_v1';
export const symmetricEmptyRowsProfile='camp_evergreen_symmetric_empty_rows_v1';
export function alignPairedOfficialRows(originalHtml,translatedHtml,enText){return alignOfficialRows(originalHtml,translatedHtml,enText,false)}
export function alignMergedOfficialPanels(originalHtml,translatedHtml,enText){return alignOfficialRows(originalHtml,translatedHtml,enText,true)}
export function alignSymmetricEmptyOfficialRows(m,originalHtml,translatedHtml,enText){
 assert(m?.translationProfile===symmetricEmptyRowsProfile&&m.fc_id==='C0013281'&&m.seriesId==='little-fox-camp-evergreen-fs0178'&&m.episodeNumber===21,'Unexpected symmetric-empty profile scope');
 return alignOfficialRows(originalHtml,translatedHtml,enText,false,true);
}
function alignOfficialRows(originalHtml,translatedHtml,enText,mergeUnequal,symmetricEmpty=false){
 const canon=textParagraphs(originalHtml);
 assert(canon.length>=4&&canon.every(x=>words(x.text).length>0),'Official Read anchors missing');
 const trans=String(translatedHtml).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
 const panels=[...trans.matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
 const panelStarts=[...trans.matchAll(/<div\b[^>]*\bclass\s*=\s*["'][ek]["'][^>]*>/gi)];
 assert(panels.length>0&&panels.length===panelStarts.length&&panels.length%2===0&&panels.every((p,i)=>p[1].toLowerCase()===(i%2?'k':'e')),'Official bilingual panels are not strictly paired');
 const lines=p=>[...p[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1]));
 const rows=[];let uneven=0,emptyPairs=0;
 for(let i=0;i<panels.length;i+=2){
  let a=lines(panels[i]),b=lines(panels[i+1]);
  if(symmetricEmpty){
   assert(a.length===b.length,'Symmetric-empty profile requires equal row counts');
   const keep=[];
   for(let j=0;j<a.length;j++){
    if(!a[j]||!b[j]){assert(!a[j]&&!b[j],'Asymmetric empty official row');++emptyPairs;}
    else keep.push(j);
   }
   a=keep.map(j=>a[j]);b=keep.map(j=>b[j]);
  }
  assert(a.length>0&&b.length>0,'Empty official bilingual panel');
  for(const x of a)assert(words(x).length>0&&!/[\u3400-\u9fff]/u.test(x)&&!residue.test(x),'Invalid official English anchor');
  for(const x of b)assert(/[\u3400-\u9fff]/u.test(x)&&!residue.test(x),'Invalid official Chinese anchor');
  if(a.length!==b.length){
   assert(mergeUnequal,'Official bilingual panel row counts differ');
   // Panel boundaries are explicit source boundaries. Preserve every ordered row,
   // neither infer a row correspondence nor skip, rewrite, or reorder content.
   ++uneven;rows.push({text:a.join(' '),translation:b.join('')});
  }else for(let j=0;j<a.length;j++)rows.push({text:a[j],translation:b[j]});
 }
 if(mergeUnequal)assert(uneven>0,'Merged panel profile requires an unequal official panel');
 if(symmetricEmpty)assert(emptyPairs===1,'Symmetric-empty profile requires exactly one paired empty row');
 assert.deepEqual(flat(rows.map(x=>x.text)),flat(canon.map(x=>x.text)),'Official Read / Trans English mismatch');
 const [head,...blocks]=enText.trimEnd().split('\n\n');
 assert.equal(head,'WEBVTT');
 const cues=blocks.map((block,i)=>{const [id,time,...lines]=block.split('\n');assert.equal(id,String(i+1));assert(/^\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}$/.test(time)&&lines.length&&lines.every(x=>x.trim()),'Invalid English cue');const t=lines.join(' ');assert(words(t).length&&!residue.test(t),'Invalid English cue anchor');return t;});
 assert.deepEqual(flat(cues),flat(rows.map(x=>x.text)),'Official paired rows differ from current English cue sequence');
 let i=0,j=0;const grouped=[];
 while(i<rows.length){
  const ri=i;assert(j<cues.length,'Missing English cue');
  let a=words(rows[i++].text).length,b=words(cues[j++]).length;
  // Join only consecutive rows/cues until both reach exactly the same
  // word boundary. No approximate matching, skipping or reordering.
  while(a!==b){
   if(a<b){assert(i<rows.length,'Missing official row');a+=words(rows[i++].text).length;}
   else{assert(j<cues.length,'Missing English cue');b+=words(cues[j++]).length;}
  }
  const group=rows.slice(ri,i);
  grouped.push({id:'p'+(grouped.length+1),text:group.map(r=>r.text).join(' '),translation:group.map(r=>r.translation).join('')});
 }
 assert.equal(j,cues.length,'English cue coverage differs');
 return grouped;
}

