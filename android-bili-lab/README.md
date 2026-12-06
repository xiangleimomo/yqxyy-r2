# B站英语精读实验室 Android V0.1

独立原生 Android 工程，包名 com.yqxyy.bililab。不依赖 Netlify 网站，不修改现有 App、数据库或发布渠道。Media3 支持 MP4 / DASH；仅尝试平台正常公开返回且获准播放的资源，不使用登录凭据或绕过访问限制。支持本地授权视频和 JSON/SRT/VTT 字幕导入。预设 BV1u1pq62EMv。实际平台播放和真机测试尚待验证。

构建：JDK17、Android SDK35、Gradle8.9，运行 gradle -p android-bili-lab assembleDebug。独立工作流及发布标签 bili-lab-android-v0.1，不覆盖原有 android-app-latest。
