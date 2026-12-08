# B站英语精读实验室 Android V0.2

独立原生 Android 工程，包名 com.yqxyy.bililab。不依赖 Netlify 网站，不修改现有 App、数据库或发布渠道。Media3 支持 MP4 / DASH；仅尝试平台正常公开返回且获准播放的资源，不使用登录凭据或绕过访问限制。支持本地授权视频和 JSON/SRT/VTT 字幕导入。预设 BV1u1pq62EMv。实际平台播放和真机测试尚待验证。

构建：JDK17、Android SDK35、Gradle8.9，运行 gradle -p android-bili-lab assembleDebug。独立工作流及发布标签 bili-lab-android-v0.2，不覆盖原有 android-app-latest。

V0.2: Adapted kid-player's public H.264/AAC selection and MergingMediaSource pattern (MIT; see THIRD_PARTY_NOTICES.txt). No cookie or access-control bypass. Explicit HTTP error status; keyboard dismissed on resolve. Real playback remains unverified.

## V0.5
App-only. Normal anonymous official-page WebView session adapted from kid-player; no backend. Still uses the public endpoint in the upstream documented test, not the WBI variant. Stops when upstream refuses. Actual native playback is reported only when playback advances at least five seconds and both decoder counters have rendered output. User device live test pending.

## V0.6
User live log confirms code=0, 4 video and 3 audio representations, but candidate filtering rejected all combinations. Accept platform-returned HTTPS MCDN ports 8082/4483 on known Bilibili CDN domains, examine both backup URL field names, prefer eligible standard-port CDN candidates; preserve original addresses and stop on access denial. Do not approve unrelated third-party hosts without verification. Log candidate host and port, not signed URL. Fixture policy tests run before APK build. Live playback pending.

## V0.7
Separate media-source load diagnostics identify the refused track, HTTP status, selected response headers and response-body length without exposing signed URLs or tokens. Request uses actual source page, honest app UA, media Accept and Media3 Range. Stop on access denial, no alternate CDN retries for refusals. Open licensed Big Buck Bunny sample for native/browser comparison. No website deployment. Live test pending.

## V0.8
HTML5 single-file MP4 is the default, DASH is a separate manual comparison with no automatic fallback. Design informed by https://github.com/keybodhi/bili-cdn and https://github.com/injahow/bilibili-parse (MIT); independently implemented in Java with existing anonymous session and URL policy. Exact returned MP4 URL is available locally even after playback failure, with user-initiated copy, ordinary browser opening for an eligible non-refused address, deadline, system DNS and actual media HTTP response. No signed URLs are written to diagnostic logs or source control. No retry on access refusal or proxy. Release provides APK, ZIP and hashes. Native Media3 is retained; website and dual independent subtitle design are not changed. Live playback remains pending.

## V0.8.1
The V0.8 real-device log returned an exact HTTPS MP4 candidate on upos-lcdn-cqgl01.solseed.cn; the app rejected it before any media HTTP request. Add a narrowly scoped MP4-only compatibility rule for this exact API-returned host on port 443, without changing DASH, rewriting URLs, bypassing remote refusal, or relaxing TLS. Host ownership is not independently established; live access and playback remain unverified. Added acceptance and negative fixtures for the exact host, sibling domains, spoofed suffix, userinfo, insecure scheme, port and fragment.

## V0.8.2
User reported successful native MP4 playback on V0.8.1. Default request is now QN80 (1080P), with manual 720P/480P/360P selections, returned quality and reported available quality list, and Media3 VideoSize diagnostics. A lower server-selected quality is explicitly reported, not hidden; anonymous access may still be limited to lower resolution, and the returned list does not establish entitlement. No automatic retries, no change to session, CDN policy, DASH comparison, or website. Actual 1080P playback pending device verification.

## V0.9
Adds user-initiated official Bilibili HTTPS WebView login, a normal nav login-state check before media resolution, and local app-only cookie/site-storage clearing. No password capture, cookie extraction, cookie injection into media requests, or backend storage. Official login can fail if the platform disallows this WebView or requires another authentication method; no workaround to restrictions is attempted. Default QN80, with higher quality options for eligible accounts; API-reported quality remains authoritative. Media diagnostics include actual response headers, open/read/close phase, exception classes, bytes read, offset, and 30-second read timeout. No access-refusal retries. The specific 720p failure remains unverified pending a real-device test. Versioned APK/ZIP filenames and aapt package/version validation before release.

## V0.9.1
User screenshot confirms signed-in state, MP4 request QN80 returned QN64, and media connection failure; old screen overflow hid diagnostics. Pin the view/copy diagnostic buttons above the scrollable screen, remove the fixed inline log panel, make complete log selectable in a scrollable dialog, and retain root-cause details. Explicit DASH comparison now uses the selected requested quality and picks only the returned eligible AVC/AAC tracks no higher than the reported quality/selection, rather than being hardcoded to QN32. Log decoded DASH dimensions. No automatic format fallback or bypass after refusal; MP4 path unchanged. Live 720p/1080p playback remains unverified. Versioned artifacts and package verification retained.

## V0.9.2
Independent subtitle lookup for the requested BV and part; existing official app-local session, no media request required. Language tracks can be selected, copied as text and exported via Android document picker as SRT. Empty tracks and network errors are reported separately from video playback. Subtitle URL allowlist and size/timeout checks retained; no credential extraction or access-control retry. Native MP4/DASH path remains unchanged, with added DNS/TLS/TCP/timeout error classification. Reference: yearzen1/bilibili-pure-apk separates subtitle track lookup and content retrieval; implemented independently. Real-device playback and subtitle availability remain unverified.

## V0.9.3
Add explicit official external player WebView mode using https://player.bilibili.com/player.html with BV and part, as documented by Bilibili. No direct media resolution, no JavaScript bridge, no cookie extraction, no alteration of API cooldown. Independent subtitle query and local imports remain available; automatic subtitle synchronization and seeking are not implemented in embedded mode. Native comparison modes remain. Actual playback and subtitle access need device verification.
