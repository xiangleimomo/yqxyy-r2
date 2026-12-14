const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('Unified app retains application identity and pins the upstream engine',()=>{
 const g=read('android/app/build.gradle'),p=read('android/prepare-pure.sh');
 assert.match(g,/applicationId 'com\.yqxyy\.english'/);assert.match(g,/versionName '[0-9]+\.[0-9]+\.[0-9]+'/);assert.match(g,/versionCode [1-9][0-9]*/);assert.match(g,/implementation project\(':pure-engine'\)/);assert.match(p,/d8d98dd3ea3b7b9016d8106a509ee7be6af0224f/);
});
test('Native player uses origin-scoped bridge and original repository',()=>{
 const p=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');
 assert.match(p,/WebViewCompat\.addWebMessageListener/);assert.match(p,/setOf\(origin\)/);assert.match(p,/repository\.getVideoInfo/);assert.match(p,/repository\.getPlayUrlDash/);assert.match(p,/OkHttpDataSource\.Factory\(BilibiliApi\.httpClient\)/);
 assert.match(p,/repository\.getSubtitleTracks/);assert.match(p,/p\.seekTo\(ms\)/);
});
test('Catalog and admin share R2 package and require published status / admin RLS',()=>{
 const p=read('js/video-study-catalog.js'),sql=read('supabase/migrations/20261209000600_video_study_catalog.sql');
 assert.match(p,/filter\(x=>x.status==="published"\)/);assert.doesNotMatch(p,/\.from\("video_study_catalog"\)/);assert.match(p,/VSCore\.validate/);assert.match(p,/video-study\/lesson/);
 assert.match(sql,/enable row level security/);assert.match(sql,/app_metadata/);assert.match(sql,/using \(status='published'\)/);
});

test('Verified account selects DASH, public guest selects progressive MP4 without bypassing rejection',()=>{const p=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');assert.match(p,/BilibiliApi\.create\(\)\.getNavInfo\(\)/);assert.match(p,/nav\.data\?\.isLogin==true/);assert.match(p,/if\(!verified\)\{/);assert.match(p,/fnval=0,fnver=0,fourk=0,platform="html5"/);assert.match(p,/if\(response\.code!=0\)throw/);assert.match(p,/if\(!mediaAllowed\)return/);assert.match(p,/repository\.getPlayUrlDash/);const js=read('assets/video-study/v1-app.js');assert.match(js,/guest_mode/);assert.match(js,/login_verified/);assert.match(js,/nativeLogout/)});

test('Both modes request 1080P and prefer the actual returned quality over advertised options',()=>{const p=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');assert.match(p,/qn=80,fnval=0/);assert.match(p,/repository\.getPlayUrlDash\(bvid,selectedCid\)/);assert.match(p,/val target=result\.quality\.takeIf/);assert.doesNotMatch(p,/val target=result\.accept_quality/);assert.match(p,/put\("requested_qn",80\)/);assert.match(p,/put\("returned_qn",result\.quality\)/)});

test('Packaged and deployed catalogue must match current source',()=>{const workflow=read('.github/workflows/build-android-app.yml'),deploy=read('.github/workflows/deploy.yml'),catalog=read('js/video-study-catalog.js');assert.match(catalog,/name="source_type"/);assert.match(catalog,/name="source_url"/);assert.match(workflow,/unzip -p YQXYY-Android.apk assets\/site\/js\/video-study-catalog.js/);assert.match(deploy,/cmp js\/video-study-catalog.js \/tmp\/deployed-catalog.js/)});

test('Mobile lesson has a full-screen shell and explicitly sized existing native player slot',()=>{
 const html=read('assets/video-study/index.html'),css=read('assets/video-study/v1.css'),outer=read('css/video-study-integration.css');
 assert.match(html,/class="study-back"[^>]*target="_top"/);
 assert.match(html,/id="nativePlayerSlot" hidden/);
 assert.match(html,/<video id="video" controls playsinline/);
 assert.match(css,/\.player\{position:relative;flex:0 0 auto;width:100%/);
 assert.match(css,/\#nativePlayerSlot:not\(\[hidden\]\),#video:not\(\[hidden\]\),#biliFrame:not\(\[hidden\]\)/);
 assert.match(css,/height:min\(56\.25vw,38dvh\)/);
 assert.match(css,/\.study-player-details\{display:none\}/);
 assert.match(css,/\#app:has\(\#sources\[open\]\) \.study-player-details\{display:block/);
 assert.match(outer,/\#app\.video-study-shell\{position:fixed;inset:0/);
 assert.match(outer,/body:has\(\#app\.video-study-shell\) \.sf-app-bottom/);
});

test('Mobile subtitles and tools use the existing player and defer dictionary lookup while playing',()=>{
 const app=read('assets/video-study/v1-app.js'),html=read('assets/video-study/index.html'),css=read('assets/video-study/v1.css');
 assert.match(app,/if\(phoneStudy\(\)\)return mobileRenderSubs\(\)/);
 assert.match(app,/if\(mobilePlaying\(\)\|\|active!==i\)mobilePlaySentence\(i\);else lookup\(value\)/);
 assert.match(app,/card\.onclick=\(\)=>mobilePlaySentence\(i\)/);
 assert.match(app,/function mobilePlaySentence[\s\S]*?if\(playCue\(c\)\)/);
 assert.match(app,/function mobileRate\(value\)[\s\S]*?biliCommand\("setRate",value\)/);
 assert.match(app,/function mobileFollow[\s\S]*?showTab\("跟读"\)/);
 assert.match(app,/details\.open=mobileUsageOpen\.has\(g\.point_id\)/);
 assert.match(html,/id="studyBottom" hidden/);
 assert.match(html,/id="studySheet"/);
 assert.match(css,/\.study:has\(\.study-mobile-subs\) #toolbar\{display:none\}/);
});

test('Official VoiceTube subtitle following is scroll sync, not speech practice',()=>{
 const app=read('assets/video-study/v1-app.js');
 assert.match(app,/mobileTool\("follow","字幕跟读",mobileToggleFollow/);
 assert.match(app,/if\(!phoneStudy\(\)\|\|mobilePrefs\.follow\)scrollStudyCard\(n,/);
 assert.match(app,/mobileTool\("marks","单词标示",mobileMarksSheet/);
 assert.match(app,/word\.cefr===mobilePrefs\.markLevel/);
 assert.match(app,/word\.type===mobilePrefs\.markType/);
 assert.match(app,/\["featured","精选句子"\],\["saved","收藏句子"\]/);
});

test('Phone subtitle typography uses explicit local Latin and CJK font stacks and four readable sizes',()=>{
 const css=read('assets/video-study/v1.css'),html=read('assets/video-study/index.html');
 assert.match(css,/--study-en-font:Roboto,"Helvetica Neue",Arial,sans-serif/);
 assert.match(css,/--study-zh-font:"Noto Sans SC","Noto Sans CJK SC"/);
 assert.match(css,/\.sub \.en,\.study-cue \.en\{font-family:var\(--study-en-font\);font-size:21px;font-weight:600;line-height:1\.46/);
 assert.match(css,/\.sub \.zh,\.study-cue \.zh\{font-family:var\(--study-zh-font\);font-size:17px;font-weight:400;line-height:1\.58/);
 assert.match(css,/\[data-study-font=xlarge\] \.study-cue \.en\{font-size:27px\}/);
 assert.match(html,/v1\.css\?v=[A-Za-z0-9_-]+/);
});

test('Mobile usage cards show grammar only and default to collapsed',()=>{
 const app=read('assets/video-study/v1-app.js'),css=read('assets/video-study/v1.css');
 assert.match(app,/if\(phoneStudy\(\)\)return mobileRenderUsage\(\)/);
 assert.match(app,/return course\.grammar\.map\(g=>/);
 assert.doesNotMatch(app,/entry\(w\.primary_cue_id\)\.words\.push\(w\)/);
 assert.match(app,/details\.open=mobileUsageOpen\.has\(expandedKey\)/);
 assert.match(app,/playRange\(first\.start_ms,last\.end_ms\)/);
 assert.doesNotMatch(app,/mobileUsageSection\("单词短语"\)/);
 assert.match(app,/body\.append\(grammarExplanation\(g\)\)/);
 assert.match(app,/usage-label","语法说明"/);
 assert.match(app,/function mobileUsageFeedback/);
 assert.match(css,/\.usage-expand\[open\] \.usage-chevron svg/);
});

test('Dual captions use the independent source clock even within one English cue',()=>{
 const C=require('../assets/video-study/v1-core.js'),app=read('assets/video-study/v1-app.js'),storage=read('assets/video-study/v1-storage.js');
 const en=[{start_ms:0,end_ms:1000,text:'First'},{start_ms:1000,end_ms:2000,text:'Second'}];
 const zh=[{start_ms:0,end_ms:800,text:'甲'},{start_ms:800,end_ms:1900,text:'乙'}];
 assert.deepEqual(C.subtitlePreviews(en,zh),['甲','乙']);
 assert.equal(C.subtitleTextAt(zh,799),'甲');assert.equal(C.subtitleTextAt(zh,800),'乙');assert.equal(C.subtitleTextAt(zh,1900),'');
 assert.equal(C.samePrimaryTrack(C.projectSubtitles(en,zh),en),true);
 assert.match(app,/syncSourceChinese\(t,i\);if\(i===active\)return/);
 assert.match(app,/C\.subtitleTextAt\(course\.sourceTracks\.zh,\(t-subtitleOffset\)\*1000\)/);
 assert.match(storage,/root\.VSCore\.samePrimaryTrack\(pack\.subtitles,en\.value\)/);
 assert.match(storage,/sourceTracks\.zh=\[\]/);
});

test('Original and translation subtitle modes migrate old settings and mask independently',()=>{
 const C=require('../assets/video-study/v1-core.js'),app=read('assets/video-study/v1-app.js'),css=read('assets/video-study/v1.css');
 assert.equal(C.captionMode(true),'show');assert.equal(C.captionMode(false),'hide');assert.equal(C.captionMode('mask'),'mask');
 assert.deepEqual(C.captionWords("It's a test."),["It's"," ","a"," ","test."]);
 assert.match(app,/for\(const value of \["show","mask","hide"\]\)/);
 assert.match(app,/mobilePrefs\.en==="mask"\)text\.append\(maskedEnglish\(c,i\)\)/);
 assert.match(app,/mobilePrefs\.zh!=="hide"\)text\.append\(subtitleChinese\(c,i\)\)/);
 assert.match(app,/updateChineseCaption\(next,text\)/);
 assert.match(app,/node\.dataset\.captionValue===text/);
 assert.match(css,/\.caption-mask-ink\{visibility:hidden/);
 assert.match(css,/\.study-cue\.active \.caption-en-masked/);
});

test('Grammar curriculum references are not invented from internal point IDs',()=>{
 const C=require('../assets/video-study/v1-core.js');
 assert.equal(C.grammarReference({point_id:'g01',point_name:'旧条目'}),null);
 assert.deepEqual(C.grammarReference({point_id:'g02',curriculum_point_id:'L1-09',curriculum_point_name:'情态动词 Can 表示能力'}),{id:'L1-09',name:'情态动词 Can 表示能力'});
 assert.equal(C.grammarReference({point_id:'g03',curriculum_point_id:'L1-09'}),null);
 assert.deepEqual(C.grammarReference({point_id:'L1-09',point_name:'情态动词Can'}),{id:'L1-09',name:'情态动词Can'});
});
test('Mobile words filter and sort reviewed vocabulary, with no invented exam levels',()=>{
 const C=require('../assets/video-study/v1-core.js'),words=[{id:'a',lemma:'atom',cefr:'B1',meaning_zh:'原子'},{id:'b',lemma:'give up',type:'phrase',cefr:'A2',meaning_zh:'放弃'},{id:'c',lemma:'core',meaning_zh:'核心'}],filter={saved:true,phrases:true,featured:true,levels:[],exam:[]};
 assert.deepEqual(C.filterStudyWords(words,[],filter,'easy').map(w=>w.id),['b','a','c']);
 assert.deepEqual(C.filterStudyWords(words,[],{...filter,exam:['toeic']},'az'),[]);
 assert.equal(C.matchingWords([...words,words[0]]).length,3);
 const app=read('assets/video-study/v1-app.js');assert.match(app,/if\(phoneStudy\(\)\)return renderMobileWords/);assert.match(app,/if\(phoneStudy\(\)\)return renderMobileShadow/);assert.match(app,/function drawWordMatch/);assert.match(app,/m\.pairs\.slice\(m\.round\*5,m\.round\*5\+5\)/);
});

test('Formal quiz counts distinct questions, not vocabulary pairing groups',()=>{
 const app=read('assets/video-study/v1-app.js'),C=require('../assets/video-study/v1-core.js');
 const quiz=Array.from({length:10},(_,i)=>({id:'q'+i,type:'matching',prompt:'Fixture '+i,pairs:[{id:'a',en:'a',zh:'甲'},{id:'b',en:'b',zh:'乙'}]}));
 assert.equal(C.validateTenQuestions(quiz).length,10);
 assert.throws(()=>C.validateTenQuestions(quiz.slice(0,5)),/10道独立/);
 assert.throws(()=>C.validateTenQuestions(quiz.map((q,i)=>i===9?{...q,prompt:'Fixture 0!'}:q)),/题目重复/);
 assert.match(app,/课程综合测验（"\+n\+"题）/);
 assert.match(app,/m\.pairs\.length\+"组"/);
});

test('Opt-in landscape study retains the native player, dual clock and Android back routing',()=>{
 const app=read('assets/video-study/v1-app.js'),html=read('assets/video-study/index.html'),css=read('assets/video-study/v1.css'),outer=read('css/video-study-integration.css'),native=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt'),main=read('android/app/src/main/java/com/yqxyy/english/MainActivity.java');
 assert.match(native,/v\.setFullscreenButtonClickListener/);
 assert.match(main,/\.subtitle-page-fullscreen,\.vs-study-landscape-shell/);
 assert.match(app,/const modes=\["both","en","zh","none"\]/);
 assert.match(app,/C\.subtitleTextAt\(course\.sourceTracks\.zh,\(t-subtitleOffset\)\*1000\)/);
 assert.match(app,/landscapeLoopIndex>=0&&mobilePlaying\(\)/);
 assert.match(app,/bridge\.requestVideoFullscreen\(true\)/);
 assert.match(app,/bridge\.requestVideoFullscreen\(false\)/);
 assert.match(html,/id="landscapeRail" hidden/);
 assert.match(html,/id="landscapeCaptions" hidden/);
 assert.match(css,/#app\.study-landscape\[data-landscape-language="none"\] #landscapeCaptions\{display:none\}/);
 assert.match(outer,/#app\.vs-study-landscape-shell \.video-study-frame/);
});

test('Landscape controls auto-hide without moving the video or hiding subtitles',()=>{
 const app=read('assets/video-study/v1-app.js'),css=read('assets/video-study/v1.css'),native=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');
 assert.match(css,/grid-template-columns:var\(--landscape-side\) minmax\(0,1fr\) var\(--landscape-side\)/);
 assert.match(css,/study-landscape-controls-hidden #landscapeRail/);
 assert.match(app,/setLandscapeControls\(d\.visible===true\)/);
 assert.match(native,/PlayerView\.ControllerVisibilityListener/);
 assert.match(native,/controllerShowTimeoutMs=if\(landscape\) 3000 else 5000/);
 assert.match(app,/video\.controls=landscapeDirectControlsBefore/);
});

test('Embedded lesson hides redundant header fullscreen and course settings only',()=>{
 const app=read('assets/video-study/v1-app.js'),css=read('assets/video-study/v1.css');
 assert.match(app,/classList\.toggle\("study-embedded-lesson",new URLSearchParams\(location\.search\)\.get\("embed"\)==="1"\)/);
 assert.match(css,/\.study-embedded-lesson \.header-actions #studyFullscreenEnter,\.study-embedded-lesson \.header-actions #settings\{display:none!important\}/);
 assert.match(app,/d\.event==="fullscreen"\)\{toggleStudyFullscreen\(\)\}/);
});

test('Published lesson uses cached catalogue and never flashes course import',()=>{
 const app=read('assets/video-study/v1-app.js'),catalog=read('js/video-study-catalog.js'),storage=read('assets/video-study/v1-storage.js');
 assert.match(catalog,/window\.VSStorage\.readCatalog\(\)/);assert.doesNotMatch(catalog,/publicLegacyRows|\.from\("video_study_source_tasks"\)/);
 assert.match(catalog,/const fresh=!isPreview&&freshRows\(\)/);
 assert.match(catalog,/if\(ready\)draw\(\)/);
 assert.match(catalog,/prefetchLesson\(row\)/);
 assert.match(app,/if\(embeddedLesson\)\{renderFormalLoad\(\);return\}/);
 assert.match(app,/else if\(!embeddedLesson\)notify\("课程已载入"\)/);
 assert.match(storage,/packFlights\.get\(path\)/);
 assert.match(storage,/root\.parent\.VSStorage\.readPack\(path\)/);
 assert.match(storage,/while\(packCache\.size>6\)/);
});

 test('Viewing mode keeps full teaching tabs only for formal courses and uses a dedicated runtime status',()=>{
 const app=read('assets/video-study/v1-app.js'),html=read('assets/video-study/index.html'),css=read('assets/video-study/v1.css');
 assert.match(app,/if\(viewingMode\)tabs\.splice\(1\)/);
 assert.match(app,/M\.runtimeSubtitles\(course\.sourceTracks\.en,course\.sourceTracks\.zh,C\.subtitlePreviews\)/);
 assert.match(html,/id="viewSubtitleStatus"/);
 assert.match(css,/\.movie-watch-mode #tabs,\.animation-watch-mode #tabs\{display:flex\}/);
 });

test('Fullscreen captions float over the stable full-height video; settings and exit are unique',()=>{
 const app=read('assets/video-study/v1-app.js'),html=read('assets/video-study/index.html'),css=read('assets/video-study/v1.css'),native=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');
 const rail=html.match(/<aside id="landscapeRail"[\s\S]*?<\/aside>/)[0];
 assert.equal((rail.match(/<button /g)||[]).length,5);assert.doesNotMatch(rail,/landscapeExit/);
 assert.match(html,/<aside id="landscapeActions"[^>]*>[\s\S]*?id="landscapeSettings"[\s\S]*?id="landscapeExit"/);
 assert.equal((html.match(/id="landscapeExit"/g)||[]).length,1);
 assert.match(css,/#app\.study-landscape #landscapeCaptions\{position:absolute;z-index:1/);
 assert.match(css,/grid-template-rows:minmax\(0,1fr\);/);
 assert.doesNotMatch(css,/grid-template-rows:minmax\(0,1fr\) auto/);
 assert.match(app,/\["landscapeOffset","offset"\]/);assert.match(app,/captionEn:.*captionZh:/);
 assert.match(native,/v\.overlayFrameLayout/);assert.match(native,/refreshFloatingCaptions\(v,d,width,height\)/);
 assert.match(native,/v\.setFullscreenButtonClickListener\(null\)/);
 assert.match(app,/function landscapeSettingsSheet\(/);assert.match(app,/mobileSheetRow\("收藏当前句子"/);
});

test('Animation and movie Watch share the same portrait subtitle rows, not the old single-caption screen',()=>{
 const app=read('assets/video-study/v1-app.js'),css=read('assets/video-study/v1.css');
 assert.match(app,/function mobileRenderSubs\(\)\{if\(!course\.subtitles\.length\)/);
 assert.match(app,/function renderSubs\(\)\{if\(phoneStudy\(\)\)return mobileRenderSubs\(\)/);
 assert.doesNotMatch(app,/function renderAnimationWatch\(/);
 assert.match(app,/if\(viewingMode\)tabs\.splice\(1\)/);
 assert.match(app,/if\(viewingMode\|\|movieContext\?\.sources\?\.length\)return viewingSettingsSheet\(\)/);
 assert.match(app,/animationListEnglish\(c,i\)/);
 assert.match(app,/animationContext\.openModule\(key\)/);
 assert.match(app,/if\(!viewingMode\)actions\.append\(mic\)/);
 assert.match(css,/\.animation-watch-mode #tabs\{display:flex\}/);
});

test('Native movie subtitle discovery uses actual player manifest and distinguishes missing body',()=>{
 const k=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt'),j=read('android/app/src/main/java/com/yqxyy/english/HlsSubtitleReader.java'),app=read('assets/video-study/v1-app.js');
 assert.match(k,/currentManifest as\? HlsManifest/);
 assert.match(k,/multivariantPlaylist\?\.subtitles/);
 assert.match(j,/String manifest=get\(url\);url=effectiveUrl/);
 assert.match(j,/已发现轨道但字幕正文读取失败/);
 assert.match(app,/function movieSubtitleLookupSheet\(/);
 assert.match(app,/确认所选字幕与当前视频版本匹配/);
 assert.match(app,/language:"both"/);
 assert.match(app,/Promise\.allSettled\(selected\.map/);
 assert.match(app,/mediaType:tv\?"tv":"movie",season,episode/);
});

test('Native study cast reuses existing DLNA session, current single-file URL and system fallback',()=>{
 const player=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt'),main=read('android/app/src/main/java/com/yqxyy/english/MainActivity.java'),cast=read('android/app/src/main/java/com/yqxyy/english/DlnaCast.java'),app=read('assets/video-study/v1-app.js');
 assert.equal((player.match(/installCastControl\(v\)/g)||[]).length,2);
 assert.match(player,/castMediaUrl=if\(DlnaCast.validMedia\(url\)\)url else ""/);
 assert.match(player,/castMediaUrl=uri.toString\(\).takeIf\{DlnaCast.validMedia\(it\)\}/);
 assert.match(player,/if\(video!=null\)\{\s*castMediaUrl=""/);
 assert.match(player,/result.durl\?\.size==1&&DlnaCast.validMedia\(url\)/);
 assert.match(player,/d.optString\("command"\)!="cast"\|\|reply===proxy/);
 assert.match(player,/drmInitData!=null/);
 assert.match(player,/if\(token==generation&&player===p&&trusted\(\)\)p.pause\(\)/);
 assert.match(main,/dlna.open\(media,seconds,onPlay\)/);
 assert.match(cast,/if\(!validMedia\(url\)\)\{[\s\S]*?setPositiveButton\("系统投屏"/);
 assert.match(app,/nativeSend\(\{action:"command",command:"cast"\}\)/);
 assert.match(app,/mobileSheetRow\("投屏到电视","",openStudyCast\)/);
});

test('Android study viewport survives portrait/landscape rotation without document scrolling',()=>{
 const app=read('assets/video-study/v1-app.js'),outer=read('css/video-study-integration.css'),css=read('assets/video-study/v1.css'),native=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');
 assert.match(outer,/html\.sf-android-app #app\.video-study-shell \.video-study-frame\{[^}]*height:100%;min-height:0!important/);
 assert.match(css,/html\.study-android-embedded #app:not\(\.study-landscape\) \.workspace>\.player\{[^}]*height:100%/);
 assert.match(css,/html\.study-android-embedded #app:not\(\.study-landscape\) #content\{[^}]*min-height:0;overflow:auto/);
 assert.match(app,/viewportHeight:topH/);
 assert.match(native,/viewportHeight\*scale-browser\.height/);
 assert.match(app,/nativeSend\(\{action:"layout",show:false\}\)/);
 const fn=app.slice(app.indexOf("function scrollStudyCard("),app.indexOf("function mobileSelect("));
 let scroll=null;const card={getBoundingClientRect:()=>({top:400,bottom:500})};
 const content={contains:n=>n===card,clientHeight:200,clientTop:0,scrollTop:100,scrollHeight:1000,getBoundingClientRect:()=>({top:20}),scrollTo:v=>scroll=v};
 new Function("content",fn+";scrollStudyCard(content.card,'center','smooth')")({...content,card});
 assert.equal(scroll.top,430);assert.equal(scroll.behavior,"smooth");
});
