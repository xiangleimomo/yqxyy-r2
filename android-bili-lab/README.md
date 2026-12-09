# 媒体解析实验室 v1.0.2
独立 Android Java 工程。删除旧 B站 Pure overlay 与上游构建依赖，不包含登录、搜索、下载、字幕、课程或网站资源。仅检测正常播放时 WebView 可见的 HTTPS M3U8/MP4 候选请求、复制地址以及 Media3 原生播放验证。不会收集请求头、修改请求、绕过访问控制或上传地址。候选不保证可播放。使用新包名 com.yqxyy.medialab；旧 APP 不受影响。构建使用 JDK17 / AGP 8.7.3 / Gradle 8.9 / SDK35；release 使用测试签名并启用 R8 缩减。独立测试分支，不部署网站。
