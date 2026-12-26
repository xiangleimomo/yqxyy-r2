import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {alignPairedOfficialRows,pairedOfficialRowsProfile} from './paired-official-subtitle-rows.mjs';
import {applyReviewedBilingual,buildBilingualVtts} from './publish-bilingual-subtitle.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const talk=x=>'<div class="talk"><span>'+x+'</span></div>';
const panel=(k,rows)=>'<div class="'+k+'">'+rows.map(talk).join('')+'</div>';
const org='<div class="original_cont_box">'+['We see a bird today.','It is blue.','We walk home.','Good night.'].map(talk).join('')+'</div>';
const enRows=['We see','a bird today.','It is blue.','We walk home.','Good night.'];
const zhRows=['我们看到','今天一只鸟。','它是蓝色的。','我们走回家。','晚安。'];
const trans=panel('e',enRows)+panel('k',zhRows);
const texts=['We see a bird','today.','It is blue.','We walk home.','Good night.'];
const vtt='WEBVTT\n\n'+texts.map((x,i)=>[i+1,'00:00:0'+i+'.000 --> 00:00:0'+(i+1)+'.000',x].join('\n')).join('\n\n')+'\n';
const rows=alignPairedOfficialRows(org,trans,vtt);
const cuts=[[6],[],[],[]];
test('joins only exact contiguous panel and cue boundaries without losing translation',()=>{
 assert.equal(rows.length,4);
 assert.equal(rows[0].text,'We see a bird today.');
 assert.equal(rows[0].translation,'我们看到今天一只鸟。');
 const out=buildBilingualVtts(vtt,rows,cuts);
 assert.equal(out.cueCount,5);
 const axis=x=>x.trim().split('\n\n').slice(1).map(b=>b.split('\n').slice(0,2));
 assert.deepEqual(axis(out.zh),axis(vtt));
 assert.deepEqual(axis(out.bilingual),axis(vtt));
 assert.equal(out.zh.trim().split('\n\n').slice(1).map(b=>b.split('\n').slice(2).join('')).join(''),zhRows.join(''));
});
test('rejects missing, extra, reordered and edited source or cue tokens',()=>{
 for(const arr of [enRows.slice(1),[...enRows,'extra'],[enRows[1],enRows[0],...enRows.slice(2)],['We saw',...enRows.slice(1)]])
  assert.throws(()=>alignPairedOfficialRows(org,panel('e',arr)+panel('k',arr.map(()=> '译文')),vtt));
 for(const edited of [vtt.replace('We see','We saw'),vtt.replace('a bird',''),vtt.replace('Good night.','Good night again.')])
  assert.throws(()=>alignPairedOfficialRows(org,trans,edited));
});
test('rejects malformed, empty, duplicated or unpaired panels',()=>{
 for(const bad of [panel('e',enRows)+panel('k',zhRows.slice(1)),panel('k',zhRows)+panel('e',enRows),trans+'<div class="k">extra</div>',trans+trans,panel('e',enRows)+panel('k',['',...zhRows.slice(1)]),panel('e',enRows)+panel('k',['[n@译文',...zhRows.slice(1)])])
  assert.throws(()=>alignPairedOfficialRows(org,bad,vtt));
});
const out=buildBilingualVtts(vtt,rows,cuts);
const m={schemaVersion:1,mode:'littlefox_bilingual_subtitle_v1',reviewStatus:'approved',publicationAuthorized:true,fc_id:'C0000001',seriesId:'demo-series',episodeNumber:1,translationProfile:pairedOfficialRowsProfile,englishSha256:sha(vtt),translationRowsSha256:sha(JSON.stringify(rows)),chineseSha256:sha(out.zh),bilingualSha256:sha(out.bilingual),cuts};
const enKey='data/demo-series/subtitles/001.vtt',indexKey='data/demo-series/episodes.json';
const index=JSON.stringify([{episodeId:1,sourceContentId:m.fc_id,modules:{watch:true},video:{source:'hls',hlsUrl:'https://example.com/video.m3u8'}}]);
const fixture=()=>{
 const data=new Map([[enKey,{text:vtt,etag:'"en"'}],[indexKey,{text:index,etag:'"index"'}]]),writes=[];
 const store={get:async k=>data.get(k)||null,head:async k=>data.get(k)||null,put:async(k,text,condition)=>{writes.push(k);if(condition['If-Match'])assert.equal(condition['If-Match'],data.get(k)?.etag);if(condition['If-None-Match'])assert(!data.has(k));data.set(k,{text,etag:'"'+sha(text)+'"'})}};
 const http=async u=>{assert(u.endsWith('/'+m.fc_id));return {ok:true,text:async()=>u.includes('/org/')?org:trans}};
 return {data,writes,store,http};
};
test('profile is opt-in and preserves English bytes/route/identity, with conditional index write and backup',async()=>{
 const f=fixture();const pre=await applyReviewedBilingual({m,...f});assert.equal(pre.status,'bilingual_subtitle_dry_run_passed');assert.equal(f.writes.length,0);
 const done=await applyReviewedBilingual({m,...f,publish:true,allowPublish:true});assert.equal(done.status,'bilingual_subtitles_published_verified');assert.equal(f.data.get(enKey).text,vtt);assert(!f.writes.includes(enKey));assert.equal(f.writes.length,4);
 const ep=JSON.parse(f.data.get(indexKey).text)[0];assert.equal(ep.sourceContentId,m.fc_id);assert.equal(ep.video.hlsUrl,'https://example.com/video.m3u8');assert.equal(ep.subtitleTracks.english,'/'+enKey);
 assert.equal(f.data.get(done.backup).text,index);
 assert.equal((await applyReviewedBilingual({m,...f,publish:true,allowPublish:true})).status,'bilingual_subtitles_already_verified');
});
test('rejects changed source hash, English hash, wrong identity, existing tracks, unknown profile, no approval',async()=>{
 for(const change of [{translationRowsSha256:'0'.repeat(64)},{englishSha256:'0'.repeat(64)},{fc_id:'C0000002'},{translationProfile:'unknown'},{translationProfile:undefined},{publicationAuthorized:false},{chineseSha256:'0'.repeat(64)}]){
  const f=fixture();await assert.rejects(applyReviewedBilingual({m:{...m,...change},...f,publish:true,allowPublish:true}));assert.equal(f.writes.length,0);
 }
 const f=fixture();const parsed=JSON.parse(index);parsed[0].subtitleTracks={chinese:'/existing.vtt'};f.data.get(indexKey).text=JSON.stringify(parsed);
 await assert.rejects(applyReviewedBilingual({m,...f,publish:true,allowPublish:true}),/mapping/);assert.equal(f.writes.length,0);
});

import {alignMergedOfficialPanels,mergedOfficialPanelsProfile} from './paired-official-subtitle-rows.mjs';
const mergedZh=['我们看到一只鸟。今天。','它是蓝色的。','我们走回家。','晚安。'];
const mergedTrans=panel('e',enRows.slice(0,2))+panel('k',[mergedZh[0]])+panel('e',enRows.slice(2))+panel('k',mergedZh.slice(1));
test('explicit merged panel policy keeps unequal panel rows contiguous without inventing pairing',()=>{
 assert.throws(()=>alignPairedOfficialRows(org,mergedTrans,vtt),/row counts differ/);
 const grouped=alignMergedOfficialPanels(org,mergedTrans,vtt);
 assert.deepEqual(grouped.map(x=>x.text),['We see a bird today.','It is blue.','We walk home.','Good night.']);
 assert.deepEqual(grouped.map(x=>x.translation),mergedZh);
 const prepared=buildBilingualVtts(vtt,grouped,[[7],[],[],[]]);
 const axis=x=>x.trim().split('\n\n').slice(1).map(b=>b.split('\n').slice(0,2));
 assert.deepEqual(axis(prepared.zh),axis(vtt));assert.deepEqual(axis(prepared.bilingual),axis(vtt));
 assert.equal(prepared.zh.trim().split('\n\n').slice(1).map(b=>b.split('\n').slice(2).join('')).join(''),mergedZh.join(''));
});
test('merged policy rejects equal-only, missing or malformed rows and edited cue sequences',()=>{
 for(const bad of [trans,mergedTrans+mergedTrans,mergedTrans.replace('a bird today.','a dog today.'),mergedTrans.replace('今天。','[n@今天。'),mergedTrans.replace('我们看到一只鸟。今天。',''),mergedTrans.replace('class="k"','class="e"')])assert.throws(()=>alignMergedOfficialPanels(org,bad,vtt));
 assert.throws(()=>alignMergedOfficialPanels(org,mergedTrans,vtt.replace('today.','tomorrow.')));
});
test('merged policy uses exact hash approval and versioned readback without touching English',async()=>{
 const rr=alignMergedOfficialPanels(org,mergedTrans,vtt),cc=[[7],[],[],[]],o=buildBilingualVtts(vtt,rr,cc);
 const mm={...m,translationProfile:mergedOfficialPanelsProfile,translationRowsSha256:sha(JSON.stringify(rr)),chineseSha256:sha(o.zh),bilingualSha256:sha(o.bilingual),cuts:cc};
 const f=fixture();f.http=async u=>({ok:true,text:async()=>u.includes('/org/')?org:mergedTrans});
 const pre=await applyReviewedBilingual({m:mm,...f});assert.equal(pre.status,'bilingual_subtitle_dry_run_passed');assert.equal(f.writes.length,0);
 const done=await applyReviewedBilingual({m:mm,...f,publish:true,allowPublish:true});assert.equal(done.status,'bilingual_subtitles_published_verified');assert.equal(f.data.get(enKey).text,vtt);assert.equal(f.writes.length,4);
 const g=fixture();g.http=f.http;await assert.rejects(applyReviewedBilingual({m:{...mm,translationRowsSha256:'0'.repeat(64)},...g,publish:true,allowPublish:true}));assert.equal(g.writes.length,0);
});

import {alignSymmetricEmptyOfficialRows,symmetricEmptyRowsProfile} from './paired-official-subtitle-rows.mjs';
const campMeta={translationProfile:symmetricEmptyRowsProfile,fc_id:'C0013281',seriesId:'little-fox-camp-evergreen-fs0178',episodeNumber:21};
const blankTrans=panel('e',[enRows[0],'',...enRows.slice(1)])+panel('k',[zhRows[0],'',...zhRows.slice(1)]);
test('narrow opt-in Camp profile ignores one genuinely empty symmetric row and nothing else',()=>{
 assert.throws(()=>alignPairedOfficialRows(org,blankTrans,vtt));
 assert.deepEqual(alignSymmetricEmptyOfficialRows(campMeta,org,blankTrans,vtt),rows);
 for(const bad of [trans,blankTrans.replace('<span></span>','<span>***</span>'),blankTrans.replace('<span></span>','<span>extra</span>'),blankTrans.replace('<span></span>','<span>译文</span>'),blankTrans.replace('<span></span>','<span> [n@ </span>'),panel('e',['',...enRows,''])+panel('k',['',...zhRows,'']),blankTrans.replace('Good night.','Good evening.')])
 assert.throws(()=>alignSymmetricEmptyOfficialRows(campMeta,org,bad,vtt));
 for(const change of [{fc_id:'C0013261'},{episodeNumber:20},{seriesId:'other'},{translationProfile:undefined}])assert.throws(()=>alignSymmetricEmptyOfficialRows({...campMeta,...change},org,blankTrans,vtt));
 assert.throws(()=>alignSymmetricEmptyOfficialRows(campMeta,org,blankTrans,vtt.replace('today.','tomorrow.')));
});
test('Camp symmetric profile requires actual English hash and source row hash and does not change English',async()=>{
 const metadata={...m,...campMeta};
 const ek='data/'+metadata.seriesId+'/subtitles/021.vtt',ik='data/'+metadata.seriesId+'/episodes.json';
 const f=fixture();f.data.set(ek,{text:vtt,etag:'"en"'});f.data.set(ik,{text:JSON.stringify([{episodeId:21,sourceContentId:metadata.fc_id,modules:{watch:true},video:{source:'hls',hlsUrl:'https://example.com/video.m3u8'}}]),etag:'"index"'});
 f.http=async u=>({ok:true,text:async()=>u.includes('/org/')?org:blankTrans});
 assert.equal((await applyReviewedBilingual({m:metadata,...f})).status,'bilingual_subtitle_dry_run_passed');assert.equal(f.writes.length,0);
 const done=await applyReviewedBilingual({m:metadata,...f,publish:true,allowPublish:true});assert.equal(done.status,'bilingual_subtitles_published_verified');assert.equal(f.data.get(ek).text,vtt);assert(!f.writes.includes(ek));
 const before=f.writes.length;await assert.rejects(applyReviewedBilingual({m:{...metadata,englishSha256:'0'.repeat(64)},...f,publish:true,allowPublish:true}),/no longer current/);assert.equal(f.writes.length,before);
});
