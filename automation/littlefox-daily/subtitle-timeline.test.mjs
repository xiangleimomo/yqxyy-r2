import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPlaybackContext,deriveTimedTrack,serializeTimedVtt} from './subtitle-timeline.mjs';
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