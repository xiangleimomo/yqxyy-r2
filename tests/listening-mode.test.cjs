const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
test("web listening toggles presentation only and restores it without touching media clock",()=>{
 const window={},document={addEventListener(){}};
 vm.runInNewContext(fs.readFileSync("js/desktop-player.js","utf8"),{window,document});
 const classes=new Set(),attrs={};const video={tagName:"VIDEO",currentTime:38,paused:false,playbackRate:1.25,src:"https://example.com/a.mp4",classList:{toggle(k){if(classes.has(k)){classes.delete(k);return false}classes.add(k);return true}}};
 const button={setAttribute(k,v){attrs[k]=v}};
 assert.equal(window.SFDesktopPlayer.toggleListening(video,button),true);
 assert.equal(button.textContent,"看视频");assert.equal(attrs["aria-pressed"],"true");assert.equal(video.currentTime,38);assert.equal(video.paused,false);assert.equal(video.playbackRate,1.25);
 assert.equal(window.SFDesktopPlayer.toggleListening(video,button),false);assert.equal(button.textContent,"熏听");assert.equal(classes.size,0);assert.equal(video.src,"https://example.com/a.mp4");
});
