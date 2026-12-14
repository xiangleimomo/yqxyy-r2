import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPlaybackContext,deriveTimedTrack,serializeTimedVtt,normalizeLittleFoxVttText} from './subtitle-timeline.mjs';
const addr='https://cdn.littlefox.com/fake-test/stream.m3u8';
const mirror='https://example.com/fake-test-trim/stream.m3u8';
const row={fc_id:'C0001234',video_url:addr,title_time:'12.083333',play_time:'300',play_subtime:'6.466'};
const sig=v=>createHash('sha256').update(v).digest('hex');
const rawXml='<source>fictional sample</source>';
const parseOfficialXML=()=>[{startMs:3000,endMs:4777,text:'test'},{startMs:5900,endMs:6010,text:'test 2'}];
let context=readPlaybackContext([row],'C0001234',addr);
const x=deriveTimedTrack({rawXml,parseOfficialXML,context});
assert.equal(x.cues[0].startMs,15083);
assert.equal(x.cues[0].endMs,16860);
assert.equal(x.record.offsetSeconds,12.083333);
assert.ok(serializeTimedVtt(x.cues).includes('00:00:15.083 --> 00:00:16.860'));
assert.equal(x.record.playbackVerification,'pending_start_middle_end');
assert(!JSON.stringify(x.record).includes('https'));
assert.equal(deriveTimedTrack({rawXml,parseOfficialXML,context,existing:{...x.record,cues:x.cues}}).state,'already_aligned');
assert.throws(()=>deriveTimedTrack({rawXml:'different',parseOfficialXML,context,existing:{...x.record,cues:x.cues}}),/original-XML/);
assert.throws(()=>readPlaybackContext([row],'C0000001',addr),/C-ID/);
assert.throws(()=>readPlaybackContext([row,row],'C0001234',addr),/C-ID/);
assert.throws(()=>readPlaybackContext([row],'C0001234',mirror),/differs/);
const editRecord={fc_id:row.fc_id,kind:'exact_authorized_trim',reviewStatus:'verified',sourceAssetSha256:sig(addr),targetAssetSha256:sig(mirror),cut_start:'12.083333'};
context=readPlaybackContext([row],row.fc_id,mirror,{editRecord});
assert.equal(deriveTimedTrack({rawXml,parseOfficialXML,context}).cues[0].startMs,3000);
context=readPlaybackContext([row],row.fc_id,mirror,{editRecord:{...editRecord,cut_start:'7.5'}});
assert.equal(deriveTimedTrack({rawXml,parseOfficialXML,context}).cues[0].startMs,7583);
assert.throws(()=>readPlaybackContext([row],row.fc_id,addr,{editRecord:{...editRecord,targetAssetSha256:sig(addr)}}),/Skip/);
for(const field of ['play_time','play_subtime']){
 const m={...row,[field]:'999'};
 const other=readPlaybackContext([m],m.fc_id,addr);
 assert.deepEqual(deriveTimedTrack({rawXml,parseOfficialXML,context:other}).cues,x.cues);
}

assert.throws(()=>readPlaybackContext([{...row,title_time:null}],row.fc_id,addr),/title_time/);
assert.throws(()=>deriveTimedTrack({rawXml,parseOfficialXML,context:{...context,cut_start:'16'}}),/overlaps dialogue/);
console.log('subtitle timeline: 16 assertions passed');
const noisy='Hello [n@world [n3@again. [i@Softly@i] [g@word@g] [s@[e@ [laughs] A @ B.';
const clean='Hello world again. Softly word  [laughs] A @ B.';
assert.equal(normalizeLittleFoxVttText(noisy),clean);
assert.equal(normalizeLittleFoxVttText('A[n@B[n3@C — [doors open]'), 'A B C — [doors open]');
const r={startMs:15083,endMs:16860,text:noisy};
assert.ok(serializeTimedVtt([r]).includes('00:00:15.083 --> 00:00:16.860\n'+clean));
assert.ok(serializeTimedVtt([r],{legacyMarkers:true}).includes(noisy));

import {isReviewedDefaultHls,legacyLabelRoute} from './three-kingdoms-subtitle-routing.mjs';
{
 const m={seriesId:'three-kingdoms',episodeNumber:1,fc_id:'C0013397',routePolicy:legacyLabelRoute};
 const en={modules:{watch:true},video:{source:'bilibili',hlsUrl:'https://example.test/valid.m3u8'}};
 const hidden={modules:{watch:false},video:{source:'direct-mp4',hlsUrl:'https://example.test/valid.m3u8'}};
 assert(isReviewedDefaultHls(m,en,true));
 assert(!isReviewedDefaultHls(m,en,false));
 assert(!isReviewedDefaultHls({...m,seriesId:'other-series'},en,true));
 assert(!isReviewedDefaultHls({...m,fc_id:'C0013398'},en,true));
 assert(!isReviewedDefaultHls(m,{...en,video:{...en.video,subtitleUrl:'/custom.vtt'}},true));
 assert(!isReviewedDefaultHls(m,{...en,video:{...en.video,hlsUrl:'https://example.test/embed'}},true));
 assert(isReviewedDefaultHls({...m,episodeNumber:7,fc_id:'C0013403'},hidden,true));
 assert(!isReviewedDefaultHls({...m,episodeNumber:7,fc_id:'C0013403'},{...hidden,modules:{watch:true}},true));
}
