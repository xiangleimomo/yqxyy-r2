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
