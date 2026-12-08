# B站字幕联动扩展（实验版）

用于本地 `/assets/video-study/` 页面中的 B站官方 iframe。

## 安装到 Chrome

1. 在仓库中下载或更新整个 `extensions/bili-subtitle-bridge/` 文件夹。
2. 打开 Chrome：`chrome://extensions/`。
3. 开启右上角「开发者模式」。
4. 选择「加载已解压的扩展程序」，选择该文件夹。
5. 回到本地视频精学页面，刷新页面后再加载 B站视频。

## 测试范围

- 父页面将 play / pause / seek / getTime / setRate 命令转发给 B站 iframe。
- iframe 内脚本尝试读取 HTML5 video 的 currentTime、播放状态及倍速。
- B站播放器 DOM 或跨域策略变化时，功能可能失效；扩展不会尝试绕过 DRM、登录权限或站点访问限制。
- 未安装扩展时仍可嵌入播放、读取可公开 CC 字幕和展示字幕列表；iframe 双向控制不可保证。

只对用户有权访问和使用的视频及字幕进行测试。此扩展不会读取或保存 B站 Cookie。
