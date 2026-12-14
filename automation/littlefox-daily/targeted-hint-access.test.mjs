import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGETED_SERIES,verifyNeroPublicPlayback,verifyNeroOfficialCatalog} from './targeted-hint-access.mjs';
const seriesId='little-fox-nero-the-talking-dog-fs0183', contentId='C0013600', officialSeriesId='FS0183';
const hint={seriesId,contentId,officialSeriesId};
const response=(free)=>async (url,init)=>{
  assert.equal(url,'https://www.littlefox.com/en/readers/detail_v2/C0013600');
  assert.equal(init.method,'POST'); assert.equal(init.redirect,'error');
  assert.equal(init.body.get('fc_id'),contentId); assert.equal(init.body.get('fs_id'),officialSeriesId);
  assert(!Object.hasOwn(init.headers,'Cookie'));
  return {json:async()=>({rs:{FC_ID:contentId,FS_ID:officialSeriesId,FREE_YN:free,CONT_TITLE:"Nero Goes Camping 4: The Bear's Roar"}})};
};
test('Nero support leaves legacy Three Kingdoms series enabled',()=>{assert.equal(TARGETED_SERIES[seriesId],officialSeriesId);assert.equal(TARGETED_SERIES['three-kingdoms'],'FS0182');});
test('Nero playback is public only for an explicit official free flag',async()=>{for(const f of ['N',undefined,false,''])assert.equal((await verifyNeroPublicPlayback(hint,response(f))).publicPlayback,false);assert.equal((await verifyNeroPublicPlayback(hint,response('Y'))).publicPlayback,true);});
test('mismatched official series/C-ID and invalid hint stop',async()=>{await assert.rejects(verifyNeroPublicPlayback(hint,async()=>({json:async()=>({rs:{FC_ID:'C0013596',FS_ID:officialSeriesId,FREE_YN:'Y'}})})),/does not match/);await assert.rejects(verifyNeroPublicPlayback({...hint,officialSeriesId:'FS0182'},async()=>{throw Error('unexpected fetch')}),/identity/);});
test('Nero catalog uses a unique absolute episode row even without a localized title',async()=>{
 const request=async()=>new Response('<dd data-contname="" data-fcid="C0013600" data-opendate="20261214" data-idx="16">');
 const scoped={...hint,episodeNumber:16,releaseDate:'2026-12-14'};
 assert.deepEqual(await verifyNeroOfficialCatalog(scoped,request),{seriesEpisodeNumber:16,contentId});
 await assert.rejects(verifyNeroOfficialCatalog({...scoped,episodeNumber:12},request),/absolute episode/);
 await assert.rejects(verifyNeroOfficialCatalog({...scoped,releaseDate:'2026-12-15'},request),/release date/);
 await assert.rejects(verifyNeroOfficialCatalog(scoped,async()=>new Response('<dd data-fcid="C0013600" data-idx="16"><dd data-fcid="C0013600" data-idx="16">')),/absolute episode/);
});
