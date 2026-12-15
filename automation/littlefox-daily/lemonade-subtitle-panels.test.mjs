import assert from 'node:assert/strict';
import test from 'node:test';
import {alignReviewedLemonadePanels,lemonadePanelProfile} from './lemonade-subtitle-panels.mjs';

const m={translationProfile:lemonadePanelProfile,seriesId:'little-fox-the-lemonade-detectives-fs0055',episodeNumber:4,fc_id:'C0005188'};
const shape=[2,4,4,3,3,3,3,3,3,3,3,3,5,3,3,4];
const talk=s=>'<div class="talk"><span>'+s+'</span></div>';
let counter=0;
const panels=shape.map((length,i)=>{
 const en=Array.from({length},()=> 'Fixture sentence '+(++counter)+'.');
 const zh=Array.from({length},()=> '中文测试句。');
 if(i===6){zh[0]='从人行道上跳下滑板。';zh[1]='他每次看到瑞安动的时候，口袋就会打开。';}
 return {en,zh};
});
const flattened=panels.flatMap(x=>x.en);
const canon=[];
for(let i=0;i<flattened.length;i++){
 const first=flattened[i];canon.push(i<8?first+' '+flattened[++i]:first);
}
while(canon.length>43){const b=canon.pop();canon[canon.length-1]+=' '+b;}
assert.equal(canon.length,43);
const org='<div class="original_cont_box">'+canon.map(talk).join('')+'</div>';
const trans=panels.map(p=>'<div class="e">'+p.en.map(talk).join('')+'</div><div class="k">'+p.zh.map(talk).join('')+'</div>').join('');

test('aligns only the reviewed official layout and corrects the two reviewed translation phrases',()=>{
 const rows=alignReviewedLemonadePanels(m,org,trans);
 assert.equal(rows.length,16);
 assert.equal(rows.flatMap(r=>r.text.split(/(?<=\.) /)).join(' '),flattened.join(' '));
 assert.match(rows[6].translation,/踩着滑板跳下人行道/);
 assert.match(rows[6].translation,/他看到瑞安每动一下，口袋就会张开/);
});
test('rejects a different episode, reshuffled panel, source wording change and absent reviewed Chinese phrase',()=>{
 assert.throws(()=>alignReviewedLemonadePanels({...m,episodeNumber:5},org,trans),/Unexpected reviewed/);
 assert.throws(()=>alignReviewedLemonadePanels(m,org,trans.replace('<div class="e">','<div class="k">')),/panel order/);
 assert.throws(()=>alignReviewedLemonadePanels(m,org,trans.replace('Fixture sentence 1.','Different sentence.')),/anchors differ/);
 assert.throws(()=>alignReviewedLemonadePanels(m,org,trans.replace('从人行道上跳下滑板','其他译文')),/wording changed/);
});
