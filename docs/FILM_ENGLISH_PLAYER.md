# 影视精读播放器 · 课程资源录入规范

## 公共播放器

页面：`/assets/film-english-player.html`。所有课程使用同一播放器，不为每课复制 HTML。
课程入口：
`/assets/film-english-player.html?lesson=/data/film-english/level-01-lesson-01.json`

课程资源继续存放于现有 R2 的 data 目录，使用现有课程发布流程，不提交 data 到 GitHub。

## 单课资源

建议目录：

- `data/film-english/level-01-lesson-01.json`：播放器配置
- `data/film-english/level-01-lesson-01/en.vtt`：英文字幕
- `data/film-english/level-01-lesson-01/zh.vtt`：中文字幕（可选）

以下仅为字段模板，空地址和时间不是实际课程数据：

```json
{
  "level": 1,
  "lessonId": 1,
  "title": "",
  "movieTitle": "",
  "hlsUrl": "",
  "subtitleUrl": "",
  "chineseSubtitleUrl": "",
  "clipStart": 0,
  "clipEnd": null,
  "subtitleTimeBase": "source",
  "englishOffset": 0,
  "chineseOffset": 0
}
```

- hlsUrl：有权使用的 M3U8；若为 MP4，则使用 videoUrl。地址必须与字幕所对应的电影版本一致。
- clipStart / clipEnd：秒，原片时间轴；如录入的是独立片段视频，则从 0 开始。
- subtitleUrl / chineseSubtitleUrl：VTT 或 SRT 文件路径；推荐使用以 /data/ 开头的站内路径。
- subtitleTimeBase：source 表示原片时间轴；clip 表示字幕从片段开头计时。
- englishOffset / chineseOffset：分别以秒为单位调整字幕相对视频的位置，正数为延后。
- 英文为逐句列表基准，中文字幕按时间重叠进行初步匹配。正式发布前应逐句审核。缺少中文时不伪造翻译。
- 课程播放入口可在现有教材页面中关联对应 lesson 配置地址；播放器不修改原有影视和 Little Fox 页面。

## 录入审核

确认视频版本、片段起止、英文字幕、中文对应关系、点击跳转、循环、倍速和横竖屏布局。未录入实际资源的课程不标记为已完成。


## V2 学习界面（统一播放器）

新增模块：字幕、单词、短语、语法、测验、听写、跟读、收藏。字幕默认逐句高亮，沿用原有字幕语言选择、循环、倍速和片段定位。无需 WhisperX 或单词级时间轴。

每课仍使用原有配置 JSON，可增加以下字段（非必填）：

```json
{
  "descriptionZh": "本课介绍",
  "materialsUrl": "/data/film-english/level-01-lesson-01/materials.json",
  "pdfUrl": "/data/film-english/level-01-lesson-01/handout.pdf"
}
```

也可以直接在课程配置中提供 materials 对象，或者 vocabulary、phrases、grammar、quiz 字段。单课 materials.json 示例（示例内容仅用于说明格式，不是已发布课程）：

```json
{
  "vocabulary": [
    {"word":"practice","phonetic":"/ˈpræktɪs/","partOfSpeech":"v.","meaningZh":"练习","example":"Practice every day.","exampleZh":"每天练习。","cueIndex":0}
  ],
  "phrases": [
    {"phrase":"keep going","meaningZh":"继续前进","example":"Keep going.","exampleZh":"继续。","cueIndex":0}
  ],
  "grammar": [
    {"title":"祈使句","explanationZh":"以动词原形开头，表示指令或建议。","example":"Keep going.","exampleZh":"继续。","cueIndex":0}
  ],
  "quiz": {
    "questions": [
      {"question":"What does keep going mean?","options":["Continue","Stop","Sleep","Wait"],"answerIndex":0,"explanation":"Keep going means continue."}
    ]
  }
}
```

cueIndex 为截取后的英文字幕列表下标，从 0 开始；answerIndex 为选项下标，从 0 开始。正式课程必须使用已核实的字幕和教学内容。

- 无 materials.json 或模块缺失时提示尚未录入，不生成虚构内容。
- 无 pdfUrl 时可通过打印字幕 / PDF 使用浏览器保存双语字幕；正式课件由 R2 PDF 提供。
- 查词优先读取本课单词资料，否则尝试公开英文词典 API（网络不可用时允许收藏，未配置中文释义时不伪造）。
- 听写直接使用对应英文字幕校验；跟读使用浏览器麦克风本地录音与回放，不提供 AI 发音评分。
- 收藏、观看位置和测验结果当前保存在浏览器 localStorage，不与既有网站账号自动同步。用户清理浏览器数据会删除本地记录。
- 保持原有配置入口、测试资源配置和 R2 代理不变。不需要为各课单独部署 HTML。
- 正式上线需验证 PC、手机、真实片源、字幕时间轴、麦克风权限与 PDF。
