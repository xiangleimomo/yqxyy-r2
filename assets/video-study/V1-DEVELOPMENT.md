# 视频精学 V1.0 开发预览
入口 /assets/video-study/ 或 #/video-study。仅替换独立模块入口；旧 video-study.js/css 保留。使用本地 vendor HLS.js。
- 课程主数据采用 V1.0 schema（course/media/subtitles/grammar/words/quiz/quiz_fallbacks）。默认读取 /data/video-study/three-kingdoms/C0013397.json；未发布时在课程设置中导入已制作的 C0013397.course.aligned.json。导入文件含真实旧字幕区间，非正式媒体验证。不会把完整字幕或未审核课程自动公开上传。
- 字幕/用法/单词/跟读/测验共用数据；对话预留。每条 cue 仅渲染一个已审核标色；真正句级边界需核验。词典为本课释义 + Free Dictionary API + 系统TTS，统一英汉全量词库未接入。
- 跟读记录和错题保存在本设备 localStorage；识别尝试 Web Speech 或已注册的 Capacitor SpeechRecognition 插件，不代表 APK 已集成；浏览器权限、并行录音和识别均需真机测试。Groq 备用服务未配置，不暴露密钥。自动模式为辅助引导、下一句播放，完整自动录音流程待后续。
- 测验支持七类题型及录音替代题；配对组有任何错配即进入重练队列；首次正确率和最终完成率分开计算。题目及媒体需要实际验收。未实现账号同步/服务器复习调度。
- 运行 node assets/video-study/v1-core.test.cjs 检验纯算法。部署后仍需实际浏览器和手机测试。
