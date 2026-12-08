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
默认展示《三国演义》第1集（C0013397）独立教学包。源视频与英文字幕从既有 R2 课程索引只读加载；中文字幕优先读取已有 bilingual track 或独立 R2 配置。无源数据时提供教学包预览。

## 扩展学习资料（v3）
课程顶层可提供 cefr（A1–C2）；词汇和短语条目可提供 cefr、definitionEn、meaningZh、phonetic、partOfSpeech、example、exampleZh、cueIndex、featured。未提供的 CEFR 显示未定级，不推测。字幕词表按实际出现顺序与频率生成，合并课程词汇；支持检索、等级、收藏和掌握状态。词典通过 Free Dictionary API 获取英文义项，发音为浏览器语音合成。短语没有在线词条时仍保留课程释义。
materials.sentenceAnalysis 为数组，条目包括 cueIndex（从 0 开始）、structure、explanationZh、points（字符串或 title/explanationZh 对象数组）；grammar/phrases 可通过 cueIndex 定位。没有审核分析的句子只提供明确标记的规则提示，不冒充完整解析。
quiz.questions 接受 options 字符串数组 + answerIndex 或 Little Fox options 对象数组 + answer。可选 cueIndex 关联原句。Test 支持课程测验、字幕听写、听力填空、错题记录；练习期间隐藏播放器字幕，逐句播放依赖可控制的直链播放器。成绩、掌握状态与收藏保存在本设备。
默认示范课从原有 R2 three-kingdoms 资源只读获取视频和字幕；教学资料使用独立 C0013397.json。可通过同名独立 R2 配置覆盖具体字段。原数据不写回。第三方 iframe 不保证逐句控制。
## 第一集标准教学包
仓库审核版：`assets/video-study/courses/three-kingdoms/C0013397.json`。R2 正式目录建议 `data/video-study/three-kingdoms/C0013397.json`，仅审核通过后发布。
- 40 个重点词汇，含语境中文义、英文释义、音标、词性、原创迁移例句；21 个短语。
- 72 个原创语法教学条目，match 为关键词数组，按真实 cue 唯一匹配；可跨连续最多 3 个字幕 cue。未匹配或有歧义的条目不强行定位。正式发布可用人工核验后的 cueIndex 替代 match。
- 10 道原创测验（理解、词汇、语法）。听写、听力填空和跟读由实际字幕时间轴生成。
- CEFR 为编辑建议，不是官方认证等级。正式发布前应核验具体词义对应等级。
- 审核清单：视频可播；英文字幕与音频一致；中文字幕时间轴存在并正确；语法定位及例句；选择题唯一正确答案；本地学习记录。当前未能从远程环境直接读取 R2 VTT，故不宣称已验证全部时间轴和中文翻译。

## 统一视频/字幕接入（本地测试）
- 在“视频与字幕接入”粘贴 B站 BV/网页链接、MP4 或 M3U8；按识别结果播放。
- B站 CC 通过 `/.netlify/functions/bili-cc-lab` 读取平台可公开访问轨道；需要登录的字幕会如实返回权限错误，不收集 Cookie。
- VSub 使用 `/.netlify/functions/vsub-jimaku`。当前公开配套脚本需先在 VSub 选定字幕记录并提供 jimakuId；未发现可证实的 BV-only 自动检索 API，不能假定仅凭 BV 号自动搜索。
- M3U8 主播放列表支持解析 EXT-X-MEDIA SUBTITLES；字幕分片读取受源站 CORS 限制。无法读取时导入授权的 VTT/SRT/JSON。
- Chrome 扩展位于 `extensions/bili-subtitle-bridge/`，安装说明见同目录 README，用于实验性 iframe 播放、暂停、跳转、倍速和进度同步。扩展内容脚本并不保证适配 B站所有版本；须实际验证消息与播放进度。
- 外挂字幕加载后转换成统一课程字幕结构；英文字幕按时间重合优先复用原课程字幕 ID，保留词汇/语法/测验引用，并为新句生成 ID。未能匹配的旧字幕暂时保留以避免引用断裂，可能需要人工核对和清理。当前为浏览器内临时课件，不自动上传 R2。
- 本地预览 `npm run dev` 不再强制要求 R2 密钥；缺少密钥时 R2 上传/代理不可用。
- 单元测试：`npm run test:video-study-media`。


### 本地联调说明

- `npm run dev` 使用 Netlify Dev 本地代理、重写规则与 Functions；`scripts/local-dev.cjs` 不使用 `--offline`，否则会关闭需要网络的功能，B站 CC/VSub 上游请求无法完成。
- 如需读取现有 R2 课程资源，请在本地 `.env` 中配置 R2 环境变量；未配置时静态播放器和 B站/VSub 字幕接口仍可测试，但 R2 课程资源读取/上传不可用。不要把 `.env` 提交到 GitHub。
- B站 iframe 逐句控制需在 Chrome 扩展管理页加载解压后的 `extensions/bili-subtitle-bridge/` 文件夹，并允许其在 `yqxxyy.netlify.app` 或 `localhost:8888` 运行。
- VSub 当前要求从 VSub 页面选定字幕记录后填写 `jimakuId`；不会假定存在仅凭 BV 号的自动搜索接口。
