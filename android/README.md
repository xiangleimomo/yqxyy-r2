# 一起学英语 Android APP

Android WebView app using the production yqxxyy website origin and its responsive mobile UI.\nVersion 1.5 extends the in-video PC-style control bar with drag-to-position subtitles, per-video subtitle timing adjustments and grouped TV episode playback. The APK includes the latest GitHub frontend snapshot. Small public R2 JSON files are cached in memory for up to 60 seconds (8 MiB total); large files, range requests and media streams are not cached.
Site data, Supabase accounts, Cloudflare R2 media and GitHub workflows stay unchanged.

- Default website: https://yqxxyy.netlify.app/
- Application ID: com.yqxyy.english
- Minimum Android: 7.0 (API 24)\n- Test version: 1.6.12; returning from fullscreen restores portrait orientation.\n- The Android Back button closes HTML fullscreen before navigating.
- Build: JDK 17; Gradle 8.9; Android Gradle plugin 8.7.3
- Build command: `cd android && gradle assembleDebug`
- APK location: `android/app/build/outputs/apk/debug/app-debug.apk`
- Auto-build: `.github/workflows/build-android-app.yml`
- Public test APK: https://github.com/xiangleimomo/yqxyy-r2/releases/download/android-app-latest/YQXYY-Android.apk

To move from Netlify to Cloudflare Pages, update websiteUrl in `app/build.gradle`
or build using `-PwebsiteUrl=https://your-domain.example/`, then install the updated APK.
Do not close Netlify until the replacement app has been installed and tested.

The website's existing mobile layout is reused. In-app WebView keeps its own login
cookies separate from Chrome. Supports internal navigation, video fullscreen, file
picking, HTTPS downloads and microphone permissions for the app's own origin.
External websites open in the phone's browser.

IMPORTANT: This APK uses an Android debug signature for private phone testing.
It has not yet been verified on a physical Android device.\nBecause GitHub test builds are debug-signed on fresh CI runners, an older APK may have a different signature: uninstall the old test app before installing version 1.1. Cloud learning records remain in Supabase; local WebView login cookies will be reset. HLS playback and subtitle
behavior should be checked on the phone. Production distribution requires a stable
private signing key, versionCode updates, and upgrade testing.

## GitHub-first Android frontend (1.2)

The release GitHub Action runs `npm run build`, then copies `dist/` into
`android/app/src/main/assets/site/` before Gradle compiles the APK.
Android WebView serves **only the public static frontend routes**
(`/`, `/index.html`, `/js/`, `/css/`, `/assets/`, `/arcade/`,
and `/source-lab/`) from this snapshot using the existing HTTPS
website origin. `/data/*` resources are fetched directly from public Cloudflare R2 by the APK. Netlify Functions and Supabase requests remain online.

This deliberately works even if the Netlify static frontend is stale.
Each new APK is a fixed snapshot of the GitHub commit that built it;
new GitHub frontend edits require a new APK build, but R2 learning
content continues to update live without rebuilding. Netlify and
its backend must remain available until the Cloudflare migration
is verified. Do not shut off Netlify early.

The production Android build is debug-signed for personal testing;
uninstall a previous install if its debug signature differs.

## V1.7.0 unified video study
Run `bash android/prepare-pure.sh` before building. The original Pure upstream is pinned, converted to a library for the existing app. Native study uses its repository and Media3 OkHttp data source, not the archived WebView resolver. UI is the existing Video Study web module, origin-scoped native messaging. Catalog requires the video_study_catalog migration; administrator registers published V1.0 R2 JSON. Real device playback, lifecycle and subtitles require acceptance testing.

V1.7.1: Require Bilibili server-confirmed login before native Bilibili study playback. Reuse upstream LoginScreen (QR/SMS/password). Separate from YQXYY accounts. Real resolution is reported by Media3. Web/other video sources remain unchanged; device acceptance is required.

V1.7.2: dual mode. Anonymous users request a single publicly available HTML5 progressive MP4 (fnval=0) using upstream API client; verified Bilibili sessions use the original DASH route. No alternate access when the server denies access. Expired sessions are cleared only on an explicit not-logged-in result; uncertain network/permission errors stop playback. The user can explicitly clear local Bilibili login, without signing out of YQXYY. CC retrieval still requires verified login; R2 subtitles continue in both modes. The old HTML5 request mode is reused, not the old WebView transport. Actual guest MP4 availability/quality needs device testing.

Both playback modes request QN80 (1080P); DASH uses the upstream QN80 default and selects the actual returned quality rather than advertised quality options. The UI distinguishes requested QN, returned QN, selected QN and decoded resolution.

V1.7.3: Administrator chooses Bilibili BV/URL or HTTPS M3U8; reads accessible CC or HLS subtitles, or imports VTT/SRT/JSON. A reviewed and authorized course stores independent en.json and zh.json and course.json under a content-addressed R2 revision. The catalogue is updated separately. Existing teaching references are protected. Server-side R2 write permissions must be verified with an authorized upload; missing/ambiguous HLS tracks require manual import. Existing playback engines unchanged.
