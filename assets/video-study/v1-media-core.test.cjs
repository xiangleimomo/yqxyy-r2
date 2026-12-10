const assert=require("node:assert/strict");const M=require("./v1-media-core.js");
assert.equal(M.identifySource("BV1xx411c7mD").type,"bilibili");
assert.equal(M.identifySource("https://www.bilibili.com/video/BV1xx411c7mD/?p=2").p,2);
assert.equal(M.identifySource("https://cdn.example.test/a/master.m3u8").type,"hls");
assert.equal(M.identifySource("https://cdn.example.test/a/movie.mp4").type,"file");
const vtt="WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello world.\n\n00:00:03.000 --> 00:00:04.000\nGoodbye.";
assert.equal(M.parseText(vtt).length,2);assert.equal(M.parseText(vtt)[0].start_ms,1000);
const srt="1\n00:00:01,000 --> 00:00:02,000\nHello.\n\n2\n00:00:02,500 --> 00:00:03,000\nBye.";
assert.equal(M.parseText(srt).length,2);
assert.equal(M.parseText(JSON.stringify({body:[{from:1.25,to:2.5,content:"Hello"}]}))[0].end_ms,2500);
assert.equal(M.parseText(JSON.stringify({detail:[{s:1,e:2,t:"Hello"}]}))[0].text,"Hello");
const master="#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID=\"subs\",NAME=\"English\",LANGUAGE=\"en\",URI=\"sub/en.m3u8\",DEFAULT=YES";
assert.equal(M.parseHlsSubtitleTracks(master,"https://cdn.example/master.m3u8")[0].url,"https://cdn.example/sub/en.m3u8");
const seg="#EXTM3U\n#EXTINF:4.0,\nseg0.vtt\n#EXTINF:3.5,\nseg1.vtt";
assert.deepEqual(M.parseHlsSegments(seg,"https://cdn.example/sub/index.m3u8").map(x=>x.offset),[0,4]);
assert.equal(M.pairCues([{start_ms:1000,end_ms:2000,text:"Hi"}],[{start_ms:1100,end_ms:1900,text:"你好"}])[0].zh,"你好");
console.log("PASS: source detection, Bilibili/VSub JSON, VTT/SRT, HLS subtitle playlists and bilingual pairing");
const existing = [
  { id: "cue-1", start_ms: 1000, end_ms: 2000, en: "Old line", zh: "旧译", highlights: [] },
  { id: "cue-2", start_ms: 5000, end_ms: 6000, en: "Keep this line", zh: "保留这句", highlights: [] }
];
const merged = M.mergeEnglishCues(existing, [
  { start_ms: 1050, end_ms: 2050, text: "Updated line" }
], "test_import");
assert.equal(merged.find(x => x.id === "cue-1").en, "Updated line");
assert.equal(merged.find(x => x.id === "cue-1").zh, "旧译");
assert.ok(merged.some(x => x.id === "cue-2"), "unmatched course cue must remain so course references do not break");

// Runtime tracks are independent; a later English track replaces Chinese-only display rows.
{
 const en=[{start_ms:1000,end_ms:3000,text:"Hello"},{start_ms:3000,end_ms:5000,text:"World"}];
 const zh=[{start_ms:1100,end_ms:2800,text:"你好"},{start_ms:3200,end_ms:4900,text:"世界"}];
 const preview=(e,z)=>e.map(c=>z.filter(x=>x.start_ms<c.end_ms&&x.end_ms>c.start_ms).map(x=>x.text).join(" "));
 assert.equal(M.runtimeSubtitles([],zh,preview).length,2);
 const both=M.runtimeSubtitles([...en,en[0]],zh,preview);assert.equal(both.length,2);assert.equal(both[0].en,"Hello");assert.equal(both[0].zh,"你好");
 assert.deepEqual(both,M.runtimeSubtitles(en,zh,preview));
}
