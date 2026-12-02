const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const guard=require('../js/web-embed-guard.js');
const origin='https://site.example.test';
const source='https://player.example.test/watch/42';
function frame(){return {attrs:{},setAttribute(k,v){this.attrs[k]=v;}};}
test('both normal and strict PC modes prohibit popups, top-level navigation, forms, downloads and JS dialogs',()=>{
  for(const strict of [true,false]){
    const f=frame();assert.ok(guard.secure(f,source,origin,{strict}));
    assert.equal(f.attrs.sandbox,strict?'allow-scripts':'allow-scripts allow-same-origin');
    assert.equal(f.attrs.referrerpolicy,'no-referrer');
    assert.ok(f.attrs.allow.includes('fullscreen'));
    assert.ok(f.attrs.allow.includes("camera 'none'"));
    assert.ok(f.attrs.allow.includes("display-capture 'none'"));
  }
});
test('same origin cannot retain allow-same-origin; known ad domains and unsafe URLs rejected',()=>{
  const f=frame();guard.secure(f,origin+'/embed',origin);assert.equal(f.attrs.sandbox,'allow-scripts');
  for(const u of ['javascript:alert(1)','http://example.test/','https://user@player.example.test/','https://player.example.test:444/','https://ads.doubleclick.net/','https://POPADS.NET./'])assert.equal(guard.validUrl(u),null,u);
  assert.ok(guard.validUrl('https://doubleclick.net.example.test/watch'));
});
test('both PC player entry points use guard before assigning source; native HLS branch stays separate',()=>{
  const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
  const movies=read('js/movies.js'),hub=read('js/movie-hub.js'),html=read('index.html');
  assert.ok(movies.indexOf('guard?.secure(frame,sourceUrl')<movies.indexOf('frame.src=sourceUrl'));
  assert.ok(hub.indexOf('guard?.secure(frame,provider.url')<hub.indexOf('frame.src=provider.url'));
  assert.match(movies,/if \(desktopWeb\) \{\s*const guard=window\.SFWebEmbedGuard/);
  assert.ok(html.indexOf('js/web-embed-guard.js')<html.indexOf('js/movies.js'));
  assert.ok(html.indexOf('js/web-embed-guard.js')<html.indexOf('js/movie-hub.js'));
});
