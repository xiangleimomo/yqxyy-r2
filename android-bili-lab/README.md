# B站英语精读 Pure V1.0

完全基于 [bilibili-pure-apk](https://github.com/yearzen1/bilibili-pure-apk) 的完整上游工程，固定提交 d8d98dd3ea3b7b9016d8106a509ee7be6af0224f（MIT © 2026 yearzen1）。构建时拉取该提交并覆盖 overlay/ 中五个文件。旧 V0.9.x Java/WebView 解析工程已从当前目录移除，Git 历史保留。网络/API、播放器数据源、DASH 与账号模块沿用原版，不绕过平台限制。仅供个人学习，使用获准观看和获取字幕的资源。

新包名 com.yqxyy.bililab.pure，可与原版和旧实验室并存。入口支持完整 BV 号及含 BV 的链接、p 分P。短链接暂不支持。新增竖屏字幕轨道状态、文字复制与点击字幕定位。没有返回字幕不等于解析失败；未实现语音识别或自动翻译。自动检查原版升级已关闭。实际播放与字幕仍需设备验证。

构建：git clone upstream，checkout 固定提交，复制 overlay/ 至工程根目录，保留 LICENSE 到 APK assets，JDK17 / Android SDK34 / Gradle wrapper assembleDebug。CI 单独发布 Pure V1.0，正式网站文件不变。
