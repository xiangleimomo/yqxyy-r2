const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

test('APK targets the verified yqxxyy production site, not the legacy origin',()=>{
  const gradle=fs.readFileSync('android/app/build.gradle','utf8');
  assert.match(gradle,/websiteUrl.*https:\/\/yqxxyy\.netlify\.app\//);
  assert.doesNotMatch(gradle,/yqxyy-r2\.netlify\.app/);
  assert.ok(Number(gradle.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1]) >= 45, 'Android versionCode must be at least 45');
  assert.match(gradle,/^\s*versionName '[0-9]+\.[0-9]+\.[0-9]+'\s*$/m);
  assert.match(gradle,/buildConfigField 'String', 'APP_URL'/);
  assert.match(gradle,/R2_DATA_ORIGIN/);
});

test('Android WebView and native R2 interception consistently use APP_URL host',()=>{
  const java=fs.readFileSync('android/app/src/main/java/com/yqxyy/english/MainActivity.java','utf8');
  assert.match(java,/browser\.loadUrl\(Uri\.parse\(BuildConfig\.APP_URL\)/);
  assert.match(java,/appendQueryParameter\("app_build"/);
  assert.match(java,/browser\.clearCache\(true\)/);
  assert.match(java,/file\.endsWith\("\/"\)/);
  assert.match(java,/R2PublicDataProxy\.intercept\(/);
  assert.match(java,/new R2DiskCache\(new File\(getCacheDir\(\), "r2-assets"\)\)/);
  assert.match(java,/r2DiskCache\)/);
  assert.match(java,/Uri\.parse\(BuildConfig\.APP_URL\)\.getHost\(\)/);
  assert.match(java,/home\.getHost\(\)\.equalsIgnoreCase\(url\.getHost\(\)\)/);
});

test('APK always bundles the current GitHub site and publishes a tagged release',()=>{
  const workflow=fs.readFileSync('.github/workflows/build-android-app.yml','utf8');
  assert.match(workflow,/npm run build/);
  assert.match(workflow,/cp -a dist\/\. android\/app\/src\/main\/assets\/site\//);
  assert.match(workflow,/gradle --no-daemon --stacktrace assembleDebug/);
  assert.match(workflow,/gh release upload/);
});

test('R2 proxy falls through for homepage and all non-data routes before path validation',()=>{
  const proxy=fs.readFileSync('android/app/src/main/java/com/yqxyy/english/R2PublicDataProxy.java','utf8');
  const guard='if (!R2PathPolicy.isR2Request(path)) return null;';
  const validation='if (!R2PathPolicy.allowed(path)) return failure(400, "Invalid R2 object path");';
  assert(proxy.includes(guard), 'Non-R2 requests must not be intercepted');
  assert(proxy.includes(validation), 'Invalid R2 paths must still be rejected');
  assert(proxy.indexOf(guard)<proxy.indexOf(validation));
});

test('Shiguang archive pages and static assets are bundled on the shared origin',()=>{
  const java=fs.readFileSync('android/app/src/main/java/com/yqxyy/english/MainActivity.java','utf8');
  const build=fs.readFileSync('scripts/build-static.cjs','utf8');
  assert.ok(build.includes("'shiguang'"));
  assert.ok(java.includes('route.equals("/shiguang/")'));
  assert.ok(java.includes('route.startsWith("/shiguang/js/")'));
  assert.ok(java.includes('else if (request.isForMainFrame()) file = "shiguang/index.html"'));
  assert.ok(fs.existsSync('shiguang/index.html'));
  assert.ok(fs.existsSync('shiguang/js/store.js'));
});
