const assert=require('node:assert/strict');const C=require('./v1-core.js');
assert.equal(C.score("I want my book","I want book").score,86);assert.equal(C.score("Don't stop","don’t stop").score,100);assert.equal(C.score("go go now","go now").missing,1);let s=C.quizStart([{id:"a"},{id:"b"}]);s=C.submit(s,"a",false);assert.deepEqual(s.queue,["b","a"]);s=C.submit(s,"b",true);s=C.submit(s,"a",true);assert.equal(C.stats(s,2).firstRate,50);assert.equal(C.stats(s,2).finalRate,100);assert.equal(C.stats(s,2).retries,1);assert.equal(C.parseVtt("WEBVTT\n\n1\n00:01.000 --> 00:02.000\nHello.")[0].start_ms,1000);console.log("PASS: text alignment, VTT and retry queue");

const word={id:"w1",frequency:"low"};const h=C.getHighlight({en:"A dense forest.",highlights:[{word_id:"w1",start_char:2,end_char:7,text:"dense"}]},[word]);assert.equal(h.surface,"dense");assert.equal(C.getHighlight({en:"A dense forest.",highlights:[{word_id:"w1",start_char:2,end_char:7,text:"wrong"}]},[word]),null);console.log("PASS: aligned package highlight compatibility");

// Runtime subtitle offset must never modify the original lesson data.
assert.equal(C.SUBTITLE_OFFSET_LIMIT,300);
assert.equal(C.normalizeSubtitleOffset(400),300);
assert.equal(C.normalizeSubtitleOffset(-400),-300);
assert.equal(C.normalizeSubtitleOffset(12.34),12.3);
assert.equal(C.normalizeSubtitleOffset("bad"),0);
assert.deepEqual(C.shiftTimeRange(30000,35000,15),[45000,50000]);
assert.deepEqual(C.shiftTimeRange(1000,3000,-2),[0,1000]);
assert.deepEqual(C.shiftTimeRange(1000,3000,-300),[0,0]);
assert.deepEqual(C.shiftTimeRange(8000,10000,3,12),[11000,12000]);
const filmPack={course:{id:"first"},media:{movie_resource_id:"tmdb-movie-123",segment_start_ms:1000,segment_end_ms:3000}},filmContext={movieResourceId:"tmdb-movie-123",offsetSource:"provider-0"};
const original=JSON.stringify(filmPack);
assert.equal(C.subtitleOffsetKey(filmPack,filmContext),C.subtitleOffsetKey({...filmPack,course:{id:"second"}},filmContext));
assert.equal(C.subtitleOffsetKey(filmPack,filmContext),C.subtitleOffsetKey({course:{id:"whole"}},filmContext));
assert.notEqual(C.subtitleOffsetKey(filmPack,filmContext),C.subtitleOffsetKey(filmPack,{...filmContext,offsetSource:"provider-1"}));
assert.notEqual(C.subtitleOffsetKey(filmPack,filmContext),C.subtitleOffsetKey({...filmPack,media:{movie_resource_id:"tmdb-movie-999"}},filmContext));
assert.equal(C.subtitleOffsetKey({course:{id:"bili"}},null),"vs-subtitle-offset:bili");
assert.deepEqual(C.shiftTimeRange(...C.episodeBounds(filmPack),15),[16000,18000]);
assert.equal(JSON.stringify(filmPack),original);
console.log("PASS: ±300s runtime offset, clipping and shared movie source preferences");
