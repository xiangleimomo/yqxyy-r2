import {textParagraphs,cleanHtml,normalize,bilingualTextParagraphs} from './core.mjs';
import assert from 'node:assert/strict';

const episodeIds=['C0013397','C0013398','C0013399','C0013400','C0013401','C0013402','C0013403','C0013404'];
export const legacyLabelRoute='three_kingdoms_public_hls_v1';

export function isReviewedDefaultHls(m,ep,allowScopedLegacy){
  if(m.routePolicy===undefined)return ep.modules?.watch===true&&ep.video?.source==='hls'&&typeof ep.video.hlsUrl==='string'&&!ep.video.subtitleUrl;
  const n=m.episodeNumber, disabled=n===7||n===8;
  if(!allowScopedLegacy||m.routePolicy!==legacyLabelRoute||m.seriesId!=='three-kingdoms'||
    !Number.isInteger(n)||episodeIds[n-1]!==m.fc_id||ep.modules?.watch!==!disabled||
    ep.video?.source!==(disabled?'direct-mp4':'bilibili')||ep.video?.subtitleUrl)return false;
  try{
    const u=new URL(ep.video.hlsUrl);
    return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname.toLowerCase().endsWith('.m3u8');
  }catch{return false;}
}

export const tk11TextProfile='three_kingdoms_11_named_emperor_signature_v1';
export function alignTk11OfficialRows(m,org,trans){
  assert(m.translationProfile===tk11TextProfile&&m.fc_id==='C0013407'&&m.seriesId==='three-kingdoms'&&m.episodeNumber===11,'Unexpected editorial translation profile');
  const original=textParagraphs(org);
  const groups=[...trans.matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
  const rows=x=>[...x[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(m=>cleanHtml(m[1])).filter(Boolean);
  const en=[],zh=[],shape=[[1,1],[3,3],[4,4],[4,4],[4,4],[2,2],[4,3],[3,3],[4,4],[6,6]];
  assert.equal(groups.length,20);
  for(let i=0;i<shape.length;i++){
    const a=groups[2*i],b=groups[2*i+1];
    assert(a[1]==='e'&&b[1]==='k','Official bilingual section pairing changed');
    const e=rows(a),z=rows(b);assert.deepEqual([e.length,z.length],shape[i],'Official section layout changed');
    if(i===6){
      assert.equal(normalize(e[2]),'sincerely');assert.equal(normalize(e[3]),'generalyuanshao');
      assert.match(z[2],/^袁绍\s+敬上$/u);
      z.splice(2,1,'敬上','袁绍');
    }
    en.push(...e);zh.push(...z);
  }
  assert(original.length===35&&en.length===35&&zh.length===35,'Unexpected official paragraph count');
  return original.map((p,i)=>{
    const a=[11,14,19].includes(i)?en[i].replace(/\bEmperor Xian\b/,'the emperor'):en[i];
    assert(normalize(a)===normalize(p.text)&&/[\u3400-\u9fff]/u.test(zh[i]),'Official English or Chinese anchor changed: '+p.id);
    return {...p,translation:zh[i]};
  });
}

export function alignReviewedTkOfficialRows(m,org,trans){
 if(m.translationProfile===tk11TextProfile)return alignTk11OfficialRows(m,org,trans);
 assert.equal(m.seriesId,'three-kingdoms','Unexpected translation series');
 if(m.translationProfile==='three_kingdoms_02_han_name_v1'){
  assert(m.episodeNumber===2&&m.fc_id==='C0013398','Unexpected Han name profile');
  const rows=bilingualTextParagraphs(org,trans);
  assert(rows.length===34&&rows[30]?.id==='p31'&&/fight for the Hans[.!]$/.test(rows[30].text),'Authorized dynasty wording changed');
  return rows.map((p,i)=>i===30?{...p,text:p.text.replace(/the Hans(?=[.!]$)/,'the Han Dynasty')}:p);
 }
 assert(m.translationProfile==='three_kingdoms_03_paired_inn_lines_v1'&&m.episodeNumber===3&&m.fc_id==='C0013399','Unexpected translation profile');
 const o=textParagraphs(org),en=[],zh=[];
 const g=[...trans.matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
 assert.equal(g.length,20,'Unexpected paired panels');
 const r=x=>[...x[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(m=>cleanHtml(m[1])).filter(Boolean);
 const pairs=[[2,2],[3,3],[2,2],[4,4],[5,5],[4,4],[4,3],[3,3],[3,3],[3,3]];
 for(let i=0;i<pairs.length;i++){
  const a=g[2*i],b=g[2*i+1];assert(a[1]==='e'&&b[1]==='k');
  const e=r(a),z=r(b);assert.deepEqual([e.length,z.length],pairs[i]);
  if(i===6){
   assert(normalize(e[1])==='zhangfeinoddedthankyou'&&normalize(e[2])==='theownerhurriedovertoanothertable','Unexpected paired inn actions');
   const marker='店家又忙着招呼';const at=z[1].indexOf(marker);
   assert(at>0&&z[1].indexOf(marker,at+1)===-1,'Unexpected Chinese combined action');
   z.splice(1,1,z[1].slice(0,at).trim(),z[1].slice(at).trim());
  }
  en.push(...e);zh.push(...z);
 }
 assert(o.length===33&&en.length===33&&zh.length===33);
 return o.map((row,i)=>{assert(normalize(row.text)===normalize(en[i])&&/[\u3400-\u9fff]/u.test(zh[i]),'Official three-kingdoms 3 anchor changed '+row.id);return {...row,translation:zh[i]};});
}
