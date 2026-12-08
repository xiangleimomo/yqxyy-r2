const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('Unified app retains application identity and pins the upstream engine',()=>{
 const g=read('android/app/build.gradle'),p=read('android/prepare-pure.sh');
 assert.match(g,/applicationId 'com\.yqxyy\.english'/);assert.match(g,/versionName '1\.7\.1'/);assert.match(g,/implementation project\(':pure-engine'\)/);assert.match(p,/d8d98dd3ea3b7b9016d8106a509ee7be6af0224f/);
});
test('Native player uses origin-scoped bridge and original repository',()=>{
 const p=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');
 assert.match(p,/WebViewCompat\.addWebMessageListener/);assert.match(p,/setOf\(origin\)/);assert.match(p,/repository\.getVideoInfo/);assert.match(p,/repository\.getPlayUrlDash/);assert.match(p,/OkHttpDataSource\.Factory\(BilibiliApi\.httpClient\)/);
 assert.match(p,/repository\.getSubtitleTracks/);assert.match(p,/p\.seekTo\(ms\)/);
});
test('Catalog and admin share R2 package and require published status / admin RLS',()=>{
 const p=read('js/video-study-catalog.js'),sql=read('supabase/migrations/20261209000600_video_study_catalog.sql');
 assert.match(p,/eq\("status","published"\)/);assert.match(p,/VSCore\.validate/);assert.match(p,/video-study\/lesson/);
 assert.match(sql,/enable row level security/);assert.match(sql,/app_metadata/);assert.match(sql,/using \(status='published'\)/);
});

test('B站播放必须通过真实登录核验',()=>{const p=read('android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt');assert.match(p,/repository\.getNavInfo\(\)/);assert.match(p,/!nav\.isLogin\|\|nav\.mid<=0/);assert(p.indexOf('verified=true')<p.indexOf('repository.getPlayUrlDash'));assert.match(p,/if\(!verified\)return/);assert.match(read('assets/video-study/v1-app.js'),/login_required/)});
