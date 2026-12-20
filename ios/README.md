# 一起学英语 · iOS 1.0.0

支持 iOS 和 iPadOS 16 及以上。工程文件为 [YQXYY.xcodeproj](YQXYY.xcodeproj)，共享 Scheme 为 YQXYY。使用 Xcode 内置的 SwiftUI、WebKit、AVFoundation 和 AVKit，无需安装 CocoaPods。

## 在设备上使用

1. 打开 App，进入原有的首页、视听、阅读或我的。第一次使用可登录已有账号，也可以按照网站的游客规则学习。
2. 进入动画故事，选择可学习的课程，点 Watch。视频下方的“精听练习”会打开苹果播放器。原网页播放器仍可直接播放。
3. 点左侧时间从该句播放，点英文单词打开系统词典。用上一句、下一句、单句循环和倍速进行精听。手动滚动后点“回到当前句”恢复跟随。双语课可以切换英文或双语。横屏时可左右对照，点全屏键可在视频内看字幕。
4. 返回时保留本机续看位置。看完后通过现有网站的 Watch 完成记录接口保存，账号同步沿用网站设置。切换账号不沿用其他账号的续看位置。退出精听后可继续使用听读、单词和 Quiz。

课程、字幕和现有账号由 [原站](https://yqxxyy.netlify.app/) 提供。使用时需要联网。系统词典可用的释义语言取决于设备上已安装的词典。AirPlay 播放画面和声音由系统管理，外接屏上的自绘字幕需要另行验证。

## 首版范围

- 原生精听用于完整的动画故事 Watch 课程。读取课程已公布的 HTTPS HLS 或 MP4 地址，优先使用网页选定线路。失败后按课程提供的备选线路重试。双语字幕不可用时尝试英文字幕。按已发布字幕的时间轴直接定位。
- 电影分集、嵌入式视频、B 站、阅读和听读沿用站点现有的网页实现。听读只显示音频与课文。保留课程访问和 Quiz 解锁规则。
- 只向受信任站点的主页面提供播放通道。子框架不能启动原生播放器。App 不读取用户密码或将网页会话令牌交给播放器。调试测试使用全新游客模拟器。
- 工程中无签名证书、私钥、R2 凭据和离线课程。未为 App Store 或 TestFlight 自动上传任何版本。

## Windows 个人测试

构建产物中的 YQXYY-iOS-1.0.0-unsigned.ipa 是未签名的真机应用包。IPA 内的程序、资源与真机编译输出逐字节一致。需要使用本人账户完成签名，手机直接点开文件不能安装。

有 Windows 电脑时，可以选择第三方工具 [AltServer](https://altstore.io/) 做个人测试。请先阅读 [Windows 安装说明](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows)。用数据线连接自己的设备并确认信任电脑。在任务栏按住 Shift 点 AltServer 图标，选择 Sideload .ipa… 和目标设备，导入本项目的 IPA。只在本机操作，不要向他人发送账户密码、验证码或证书。仅信任你自己的开发者身份。开发者模式会开启额外的开发功能，请先阅读设备提示再决定是否开启。普通账户直装通常每 7 天需要重新签名安装。未在实体设备上验证此步骤。

## 编译和测试

在 Mac 上打开工程，选择 iPhone 或 iPad 模拟器运行。要安装到自己的设备，在 Xcode 的 Signing & Capabilities 中选择自己的 Team，保留自动签名。若当前团队无法注册默认标识符 com.yqxyy.english，请改用团队持有的唯一 Bundle ID。TestFlight 分发需使用有权限的开发者团队和 App Store Connect 中匹配的 App 记录。

在仓库根目录执行以下检查。网页集成测试使用项目的 Playwright 依赖和本机 WebKit。

```sh
node --check js/app.js
npm test
node --check ios/English/StudyBridge.js
WEBKIT=1 node ios/Tests/Bridge.cjs
bash ios/ci.sh
bash ios/simulator.sh iPhone
bash ios/simulator.sh iPad
```

在全新测试模拟器上执行 `CHECK_LESSON=1 bash ios/simulator.sh iPhone` 会以游客身份进入《三国演义》第 1 集，验证播放时钟、双语字幕、逐句定位、倍速、单句循环和本机续看。该检查需要能访问现有站点和公开课播放服务。测试代码只在模拟器 Debug 配置中生效。

## GitHub Actions

独立工作流 [ios-app.yml](../.github/workflows/ios-app.yml) 只读检出代码。向 ios/1.0.0 分支提交 iOS 文件改动且提交说明含 `[ios-check]` 时运行。需要验证在线课程时同时加 `[ios-lesson]`。流程不发布网站、不打包安卓、不上传课件。

- YQXYY-Simulator.app.zip 解压后用于 Apple 芯片 Mac 的 iOS 模拟器。
- YQXYY-iOS-1.0.0-unsigned.ipa 可供本人后续签名测试。
- YQXYY-unsigned-iphoneos.app.zip 为未签名的真机编译产物。直接安装到 iPhone 或 iPad 需要先完成苹果签名。
- iPhone.png 和 iPad.png 用于检查启动页面。启用在线课堂测试后可在日志中查看结果。
