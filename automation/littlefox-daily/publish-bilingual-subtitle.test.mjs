import test from 'node:test';
import assert from 'node:assert/strict';
import {applyReviewedBilingualBatch,validateReviewedBilingualBatch} from './publish-bilingual-subtitle.mjs';
import {legacyBatchRejection,validateBilingualRetry} from './bilingual-batch-retry.mjs';
const manifest=(episodeNumber,extra={})=>({
 schemaVersion:1,mode:'littlefox_bilingual_subtitle_v1',reviewStatus:'approved',publicationAuthorized:true,
 fc_id:'C'+String(episodeNumber).padStart(7,'0'),seriesId:'little-fox-rocket-girl-fs0065',episodeNumber,
 ...Object.fromEntries(['englishSha256','translationRowsSha256','chineseSha256','bilingualSha256'].map(k=>[k,'0'.repeat(64)])),
 cuts:[],...extra
});
test('a reviewed non-Three-Kingdoms batch is accepted and ordered',()=>{
 const a=manifest(157),b=manifest(153);
 assert.deepEqual(validateReviewedBilingualBatch([a,b]),[b,a]);
 assert.deepEqual(validateReviewedBilingualBatch([manifest(1,{seriesId:'another-series'}),manifest(2,{seriesId:'another-series'})]).length,2);
});
test('duplicate IDs or episodes, mixed series, missing approval and corrections stay blocked',()=>{
 const a=manifest(153), cases=[
  [a], Array.from({length:9},(_,i)=>manifest(i+1)), [a,manifest(154,{fc_id:a.fc_id})],
  [a,manifest(153,{fc_id:'C0000154'})], [a,manifest(154,{seriesId:'another-series'})],
  [a,manifest(154,{publicationAuthorized:false})], [a,manifest(154,{cueBoundaryCorrection:{}})],
  [a,manifest(154,{retryOfRunId:'12345678'})]
 ];
 for(const pair of cases)assert.throws(()=>validateReviewedBilingualBatch(pair));
});
test('an invalid live caption fails before any batch writes',async()=>{
 let writes=0;
 const store={get:async()=>null,put:async()=>++writes};
 await assert.rejects(applyReviewedBilingualBatch({manifests:[manifest(153),manifest(154)],store,allowPublish:true}),/English timing/);
 assert.equal(writes,0);
});
test('retry accepts only add-only original manifests rejected before writes',()=>{
 const r={schemaVersion:1,originalCommit:'1'.repeat(40)};
 const q={mode:'littlefox_bilingual_batch_v1',requestedPublish:true,status:'failed',items:[],error:legacyBatchRejection};
 const a='A\tautomation/littlefox-daily/bilingual-supplements/C0008625.json';
 const b=a.replace('8625','8626');
 assert.deepEqual(validateBilingualRetry(r,q,a+'\n'+b),['C0008625','C0008626']);
 assert.throws(()=>validateBilingualRetry(r,{...q,items:[{}]},a+'\n'+b));
 assert.throws(()=>validateBilingualRetry(r,{...q,error:'unrelated'},a+'\n'+b));
 assert.throws(()=>validateBilingualRetry(r,q,a+'\n'+b.replace(/^A/,'M')));
 assert.throws(()=>validateBilingualRetry(r,q,a+'\n'+b+'\nA\tother'));
});

// Run the opt-in paired-row regression suite before any reviewed publication.
import './paired-official-subtitle-rows.test.mjs';
