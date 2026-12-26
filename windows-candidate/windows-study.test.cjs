const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),guard=require('./site/js/web-embed-guard.js');
const movies=fs.readFileSync('./site/js/movies.js','utf8'),hub=fs.readFileSync('./site/js/movie-hub.js','utf8'),study=fs.readFileSync('./site/assets/video-study/v1-app.js','utf8'),host=fs.readFileSync('./Program.cs','utf8');
test('Windows study automatically selects compatibility for every selected HTTPS external source',()=>{
 assert.match(movies,/desktopWeb&&embedded&&sourceUrl&&\(windowsApp\|\|sourceUrl===webCompatibilityUrl\)/);
 assert.match(movies,/secureEmbed:desktopWeb\?\(frame=>!!webGuard\?\.secure\(frame,sourceUrl,window.location.origin,\{strict:windowsApp\?false:webGuard.strictMode\(\),compatibility:webCompatibility\}\)/);
 assert.match(movies,/addGuardControls:desktopWeb&&!windowsApp\?/);
 assert.match(hub,/compatibility:windowsApp\|\|compatibility===true/);
 assert.match(hub,/if\(desktop&&!windowsApp\)guardBar=guard.addControls/);
 const attrs={sandbox:'allow-scripts allow-same-origin'},frame={setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k]};
 for(const url of ['https://example.com/embed/1','https://example.org/embed/2']){guard.secure(frame,url,'https://yqxxyy.netlify.app',{strict:false,compatibility:true});assert(!attrs.sandbox)}
 assert(!guard.secure(frame,'http://example.com/','https://yqxxyy.netlify.app',{compatibility:true}));
 assert.match(host,/core.NewWindowRequested\+=\(s,e\)=>\{e.Handled=true/);
 assert.match(host,/core.NavigationStarting\+=\(s,e\)=>\{if\(!MediaPolicy.Trusted\(e.Uri\)\)e.Cancel=true/);
});
test('Windows reader preserves original cues, dictionary, timing and bookmarks; only Windows wide layout changes',()=>{
 assert.match(study,/if\(windowsStudy&&!phoneStudy\(\)\)return windowsRenderSubs\(\)/);
 assert.match(study,/time\(c.start_ms\),jump/);assert.match(study,/lookup\(value\)/);
 assert.match(study,/toggleSave\("sentences",c.id\)/);assert.match(study,/subtitleChinese\(c,i\)/);
 assert.match(study,/phoneStudy\(\)\|\|windowsStudy\?"center":"nearest"/);
 assert.match(study,/grammarExplanation\(g\)/);
});
test('native handoff arms host before external iframe and waits for verified player readiness',()=>{
 const source=fs.readFileSync('MovieHandoff.cs','utf8');
 assert.match(movies,/this.onNativeHandoffArmed=key=>/);
 assert.match(source,/onNativeHandoffArmed/);
 assert.match(movies,/if\(switched\)\{fallback\(\);return;\}/);
 assert.match(movies,/if\(desktopWeb&&!ordinaryWindows&&!windowsApp\)/);
 assert.match(source,/CanPreflight\(x.Scoped,HandoffPolicy.ExactDirectResponse\(x.Url.AbsoluteUri,directSource/);
 assert.match(source,/if\(credentials\|\|req.Method!="GET"/);
});

test('native preflight can proceed on a successful provider-scoped response without requiring a direct iframe video clock',()=>{const h=fs.readFileSync('MovieHandoff.cs','utf8');assert.match(h,/elapsed>=2.5&&\(scoped\|\|\(exactDirect&&hasVideoState\)\)/);assert.match(h,/ScopedResponse\(provider,referrer,origin\)/);assert.match(h,/if\(!Active\(\)\|\|offered\)return;/);assert.match(h,/CHECKING_MEDIA/);assert.match(movies,/HOST_NOT_ARMED/);assert.match(movies,/PREFLIGHT_FAILED/);});
test('custom Windows native controls reuse real media bridge, no transport changes and no Android modification',()=>{
 const ui=fs.readFileSync('site/assets/video-study/windows-player-ui.js','utf8');
 assert.match(ui,/video.currentTime-10/);assert.match(ui,/video.currentTime\+10/);
 assert.match(ui,/cb.step\?\.\(-1\)/);assert.match(ui,/cb.step\?\.\(1\)/);
 assert.match(study,/d.event==="control"&&window.YQXYYWindows/);
 assert.match(study,/landscapeSeek\(d.position\)/);
 assert.match(fs.readFileSync('site/assets/video-study/windows-study.css','utf8'),/win-player-host>video\{max-height:none!important/);
});
test('story-style bottom bar offers four direct caption modes, looping, and one settings entry',()=>{
 const ui=fs.readFileSync('site/assets/video-study/windows-player-ui.js','utf8'),css=fs.readFileSync('site/assets/video-study/windows-study.css','utf8');
 assert.match(ui,/\['en','英文'\],\['both','中英文'\],\['zh','中文'\],\['none','无字幕'\]/);
 assert.match(ui,/cb.loop\?\.\(\)/);assert.match(ui,/cb.language\?\.\(language\)/);assert.match(ui,/cb.settings\?\.\(\)/);
 assert.match(study,/function windowsToggleLoop/);assert.match(study,/function windowsLoopRange/);
 assert.match(study,/t>=b\[1\]\/1000/);assert.match(study,/captionEnabled:true/);assert.match(css,/70af2d/);
 assert.match(css,/data-landscape-native=true\] :is\(#landscapeRail,#landscapeActions\)\{display:none!important\}/);
});
test('Windows true fullscreen uses entire monitor not maximized working area, restores original state',()=>{
 assert.match(host,/Rectangle monitor=Screen.FromControl\(this\).Bounds/);
 assert.match(host,/oldBounds=oldState==FormWindowState.Normal\?Bounds:RestoreBounds/);
 assert.match(host,/WindowState=FormWindowState.Normal;bar.Visible=false;MinimumSize=Size.Empty;FormBorderStyle=FormBorderStyle.None;Bounds=monitor;TopMost=true/);
 assert.match(host,/Bounds=oldBounds;bar.Visible=oldMenuVisible;WindowState=oldState/);
 assert.match(host,/Deactivate\+=\(s,e\)=>\{if\(immersive\)TopMost=oldTopMost/);
 assert.match(host,/core.ContainsFullScreenElementChanged\+=.*browserFullscreen=core.ContainsFullScreenElement/);
 assert.match(host,/if\(!MediaPolicy.Trusted\(e.Source\)\)return/);
 assert.match(study,/parent.YQXYYWindows\|\|parent.YQXYYAndroidApp/);
 const cap=fs.readFileSync('site/js/mobile-caption-fullscreen.js','utf8');assert.match(cap,/window.YQXYYWindows.requestVideoFullscreen\(!!enter\)/);
});
