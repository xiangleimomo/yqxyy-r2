# 用户授权视频后补
在课程其他模块已正式发布后，以同一 C-ID 建立 Cxxxxxxx.json。以下为合成示例：

```json
{
  "schemaVersion": 1,
  "mode": "littlefox_video_supplement_v1",
  "reviewStatus": "approved",
  "publicationAuthorized": true,
  "publicDistribution": true,
  "contentId": "C0000002",
  "seriesId": "sample",
  "episodeNumber": 2,
  "hlsUrl": "https://media.example.org/authorized.m3u8"
}
```

仅提交有权在本平台公开分发的 HTTPS M3U8，不提交凭据、token、私有或受限试看地址。替换已有不同地址需明确授权并设置 replaceExisting:true。创建或修改单个补充文件触发原 Action；只修改该集视频字段和 Watch，备份并读回 episodes.json，不改课件和学习记录。发布报告不输出 URL；实际终端播放单独验收。
