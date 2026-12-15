import assert from 'node:assert/strict';
import test from 'node:test';
import {alignReviewedCampTranslation,campEvergreenReviewProfile} from './camp-evergreen-subtitle-review.mjs';
const seriesId='little-fox-camp-evergreen-fs0178';
const cases=[
 [2,'C0013262',39,4,'Walk past Cabin 6.','七号小屋','六号小屋'],
 [18,'C0013278',43,41,'We bought all the ice cream.','吃不完的吃冰激凌','吃不完的冰激凌']
];
const talk=s=>'<div class="talk"><span>'+s+'</span></div>';
for(const [episodeNumber,fc_id,count,p,anchor,before,after] of cases){
 const m={seriesId,episodeNumber,fc_id,translationProfile:campEvergreenReviewProfile};
 const e=Array.from({length:count},(_,i)=>i===p-1?anchor:'Fixture line '+(i+1)+'.');
 const z=Array.from({length:count},(_,i)=>i===p-1?'她说：'+before+'。':'测试中文。');
 const original='<div class="original_cont_box">'+e.map(talk).join('')+'</div>';
 const trans='<div class="e">'+e.map(talk).join('')+'</div><div class="k">'+z.map(talk).join('')+'</div>';
 test(fc_id+' changes only the explicitly reviewed Chinese phrase',()=>{
  const output=alignReviewedCampTranslation(m,original,trans);
  assert.deepEqual(output.map(x=>x.text),e);
  assert.deepEqual(output.map(x=>x.translation),z.map((x,i)=>i===p-1?x.replace(before,after):x));
 });
 test(fc_id+' rejects an incorrect episode, English anchor or source correction text',()=>{
  assert.throws(()=>alignReviewedCampTranslation({...m,episodeNumber:episodeNumber+1},original,trans),/Unexpected/);
  assert.throws(()=>alignReviewedCampTranslation(m,original.replace(anchor,'Wrong anchor.'),trans.replace(anchor,'Wrong anchor.')),/source wording changed/);
  assert.throws(()=>alignReviewedCampTranslation(m,original,trans.replace(before,'译文已变')),/source wording changed/);
 });
}
