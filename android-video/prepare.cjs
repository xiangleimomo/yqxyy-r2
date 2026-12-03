/* All patches are applied to a disposable copy, not the learning APK or website. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'android-video-build');
fs.rmSync(out,{recursive:true,force:true});
fs.cpSync(path.join(root,'android'),out,{recursive:true,filter:p=>!/(?:^|[\\/])(?:\.gradle|build|site)(?:[\\/]|$)/.test(p)});
const site=path.join(out,'app/src/main/assets/site');
fs.mkdirSync(site,{recursive:true});fs.cpSync(path.join(root,'dist'),site,{recursive:true});
function patch(file,from,to){
  const full=path.join(out,file),s=fs.readFileSync(full,'utf8');
  assert.equal(s.split(from).length,2,'Expected exactly one anchor: '+file+' '+from.slice(0,80));
  fs.writeFileSync(full,s.replace(from,()=>to));
}
patch('app/build.gradle',"applicationId 'com.yqxyy.english'","applicationId 'com.yqxyy.video'");
const gradle=path.join(out,'app/build.gradle');
fs.writeFileSync(gradle,fs.readFileSync(gradle,'utf8').replace(/versionCode \d+/,'versionCode 1').replace(/versionName '[^']+'/,"versionName '1.0.0'"));
patch('app/src/main/res/values/strings.xml','一起学英语','一起看英语');
patch('app/src/main/java/com/yqxyy/english/MainActivity.java','releases/tag/android-app-latest','releases/tag/android-video-latest');
const index='app/src/main/assets/site/index.html';
patch(index,'<title>English Story Learning</title>','<title>一起看英语</title>\n  <link rel="stylesheet" href="css/video-mode.css?v=1">');
patch(index,'  <script defer src="js/mobile-games.js?v=20261009-1"></script>','  <script defer src="js/video-mode.js?v=1"></script>\n  <script defer src="js/mobile-games.js?v=20261009-1"></script>');
patch('app/src/main/assets/site/js/app.js','App.start();','// Video edition starts after its isolated route overlay loads.');
const updateFile=path.join(site,'js/app-updates.js');
fs.writeFileSync(updateFile,fs.readFileSync(updateFile,'utf8').replaceAll('android-app-latest','android-video-latest').replaceAll('YQXYY-Android.apk','YQXYY-Video.apk'));
fs.copyFileSync(path.join(__dirname,'video-mode.js'),path.join(site,'js/video-mode.js'));
fs.copyFileSync(path.join(__dirname,'video-mode.css'),path.join(site,'css/video-mode.css'));
fs.writeFileSync(path.join(out,'app/src/main/res/drawable/app_icon.xml'),'<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108"><path android:fillColor="#164A57" android:pathData="M18,4 L90,4 Q104,4 104,18 L104,90 Q104,104 90,104 L18,104 Q4,104 4,90 L4,18 Q4,4 18,4 Z"/><path android:fillColor="#FFFFFF" android:pathData="M22,28 L86,28 Q92,28 92,34 L92,74 Q92,80 86,80 L22,80 Q16,80 16,74 L16,34 Q16,28 22,28 Z"/><path android:fillColor="#164A57" android:pathData="M45,39 L45,69 L72,54 Z"/></vector>');
console.log('Independent video app ready: com.yqxyy.video v1.0.0');
