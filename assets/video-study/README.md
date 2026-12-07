# 视频精学（Video Study）

独立于原有 Little Fox、光影课堂和阅读模块。页面入口：`/assets/video-study/`

## 当前实现
- VoiceTube 风格双栏界面，桌面左右布局、移动端上下布局。
- MP4 / WebM / OGG 直链播放；M3U8 使用 HLS.js（Safari 优先原生 HLS）。
- B 站、YouTube 和其他可嵌入网页采用 iframe。第三方 iframe 是否允许嵌入、是否开放时间轴控制由源站决定。
- VTT / SRT 英文与中文字幕导入、字幕列表、点击字幕定位、当前句高亮、双语显示。
- Usage、Video Words、Shadowing、Test 根据课程 JSON 资料字段渲染。
- 跟读录音使用浏览器麦克风，录音只在当前页面内存中，不上传。
- 未录入课程内容显示“待整理”，不自动编造字幕、词汇、短语或测验。

## R2 课程配置
页面可通过参数加载 R2 课程 JSON：
`/assets/video-study/?lesson=/data/video-study/three-kingdoms/C0013411.json`

示例：
```json
{
  "id": "three-kingdoms-15",
  "series": "三国演义",
  "episode": 15,
  "courseCode": "C0013411",
  "title": "三国演义 · 第15集",
  "videoUrl": "",
  "hlsUrl": "",
  "embedUrl": "",
  "subtitleUrl": "/data/video-study/three-kingdoms/C0013411/en.vtt",
  "chineseSubtitleUrl": "/data/video-study/three-kingdoms/C0013411/zh.vtt",
  "subtitleTimeBase": "source",
  "clipStart": 0,
  "clipEnd": null,
  "englishOffset": 0,
  "chineseOffset": 0,
  "materials": {
    "vocabulary": [],
    "phrases": [],
    "grammar": [],
    "quiz": { "questions": [] }
  }
}
```

- `videoUrl`：MP4 等浏览器可直接播放的媒体地址。
- `hlsUrl`：M3U8 地址。
- `embedUrl`：第三方嵌入播放器地址。
- `subtitleUrl` / `chineseSubtitleUrl`：VTT 或 SRT 字幕地址。
- `englishOffset` / `chineseOffset`：字幕偏移秒数，正数表示延后。
- `materials.vocabulary`：word、phonetic、partOfSpeech、meaningZh、example、exampleZh、cueIndex。
- `materials.phrases`：phrase、meaningZh、example、exampleZh、cueIndex。
- `materials.grammar`：title、explanationZh、example、exampleZh、cueIndex。
- `materials.quiz.questions`：question、options、answerIndex、explanation。

## 资源发布约定
课程 JSON、VTT/SRT、词汇和测试资料放在现有 R2 的 `data/video-study/` 路径下，不提交真实课程数据、视频文件、密钥或私有地址到 GitHub。课程页面只负责读取和呈现资源。

## 示范课
默认展示《三国演义》第15集（C0013411）的课程框架。仓库当前未内置该集视频链接和审核后的双语字幕；可通过页面临时接入视频，或上传课程 JSON 和字幕到 R2 后用 lesson 参数加载。

## 扩展学习资料（v3）
课程顶层可提供 cefr（A1–C2）；词汇和短语条目可提供 cefr、definitionEn、meaningZh、phonetic、partOfSpeech、example、exampleZh、cueIndex、featured。未提供的 CEFR 显示未定级，不推测。字幕词表按实际出现顺序与频率生成，合并课程词汇；支持检索、等级、收藏和掌握状态。词典通过 Free Dictionary API 获取英文义项，发音为浏览器语音合成。短语没有在线词条时仍保留课程释义。
materials.sentenceAnalysis 为数组，条目包括 cueIndex（从 0 开始）、structure、explanationZh、points（字符串或 title/explanationZh 对象数组）；grammar/phrases 可通过 cueIndex 定位。没有审核分析的句子只提供明确标记的规则提示，不冒充完整解析。
quiz.questions 接受 options 字符串数组 + answerIndex 或 Little Fox options 对象数组 + answer。可选 cueIndex 关联原句。Test 支持课程测验、字幕听写、听力填空、错题记录；练习期间隐藏播放器字幕，逐句播放依赖可控制的直链播放器。成绩、掌握状态与收藏保存在本设备。
默认示范课从原有 R2 three-kingdoms 资源只读获取视频、字幕、词汇和测验；可通过独立 C0013411.json 补充 materials、cefr、中文字幕。原数据不写回。第三方 iframe 不保证逐句控制。