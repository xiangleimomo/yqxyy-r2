# 独立电影字幕准备流程

## 本次核查与真实验收边界

核查 main 基准：59e710b082151d441b0324400e1650c8dd6cf5fc。

- 原有 film-english-subtitle-test.yml 仅枚举 HLS EXT-X-MEDIA 字幕轨道，不下载、不校验时间轴、不上传。
- source-lab/subtitle-films.json 有影片名称/年份，但不是授权清单，也没有 TMDB/R2 目录映射。不能直接视为可批量发布任务。
- docs/Movie_Classroom.md 记载 data/movie-series.json 与 data/movies/<series>/movies.json；这是代码/文档约定，本次未读到 R2 实际数据，不代表线上已确认存在。
- Little Fox 使用 data/series-list.json、data/<series>/episodes.json 和 subtitles/NNN.vtt，独立报告位于 data/__littlefox-sync/；本改动不修改其文件或流程。
- sync-movie-library-r2.yml 注明此前 R2 GET/PUT 返回 403 并保留手动触发。当前密钥是否修复尚未真实验证。
- 本次环境访问公开 R2 与网站 /data/ 失败。没有上传《玩具总动员》字幕，没有完成真人工授权核查，没有验证真实影片音画同步。
- 引用聊天只带入最近消息的预览，未带入85节课程正文/V9教材；当前工具没有 read_thread，故没有重新编写或替代已确认目录。

## 新增能力

film-subtitle-prepare.yml 与 Little Fox、播放器和原 HLS 轨道检测完全独立。PR 自动运行无凭据测试；正式处理仅 main 的 workflow_dispatch，可选 publish，默认 false。

当前支持已授权的独立 UTF-8 SRT / 完整 WebVTT 双轨；语言按明确的 en/eng、zh/zho/chi/cmn 标签规范化，不从电影名推断。字幕文本语言、翻译质量、听障轨/强制轨是否适用需要来源审查。HLS 分片、X-TIMESTAMP-MAP、ASS、带标记字幕会停止并要求人工处理，不能把分片时间当整片时间。

时间轴检查：时间码格式、分钟秒值、正时长、起始顺序、不得超过核验片长；允许重叠但在报告中计数。时间轴结构通过不代表与音视频同步，仍须用同一 mediaVersion 抽查片头/中/尾及偏移。

每轨生成 SRT、VTT、JSON（毫秒 start/end/text）。先读取指定 R2 电影目录，必须找到唯一 movieId 且 tmdbId/tmdb_id 一致，未知结构直接失败。只写该目录下 subtitles/<movieId>/prepared/<version>/，不会修改播放器索引、现有字幕或 Little Fox。

每个对象 create-only 上传并 SHA256 读回，最后写 complete.json；重跑验证所有文件后才跳过。中途失败不写完成标记，后续可校验已有相同对象后续传，遇到不同内容立即停止。只要读取/条件写失败（包括403），就停止，不退回无条件覆盖。

## 配置单片任务

将已核验任务保存为 GitHub Actions secret FILM_SUBTITLE_JOB_JSON。不要把签名 URL、授权材料或密钥提交到 Git 或写入公有 R2。任务字段：

- schemaVersion: 1
- tmdbId: 862（首片验收固定《玩具总动员》）
- catalogKey: 实际核实的 data/movies/<series>/movies.json，不能照抄猜测
- movieId: 上述文件实际唯一 ID，且条目必须有明确 tmdbId 或 tmdb_id
- durationMs: 与字幕相同剪辑版本的核验时长（整数毫秒）
- mediaVersion: 可追溯的影片版本标识
- rights: holder、evidenceRef（内部证据编号）、reviewed: true、allowConversion: true、allowR2Redistribution: true
- tracks: 恰好两项；各含 language、format（srt/vtt）、url（HTTPS）、sha256（原文件字节64位小写摘要）

代码中的 reviewed 布尔值不是授权证明；操作人员必须先检查权利人和授权范围。evidenceRef 用于内部追溯，不把授权文件发布为公有字幕附件。

R2 复用已有 R2_ENDPOINT、R2_BUCKET、R2_ACCESS_KEY_ID、R2_SECRET_ACCESS_KEY。先修复凭据并确认实际目录；默认干跑生成 artifact，在实际映射/授权不全时不会写 R2。

## 首片与批处理交付顺序

1. 从原聊天恢复授权材料、85节课程目录和V9模板；不根据预览重建。
2. 读实际 R2 电影索引、对应 movies.json 和现有字幕状态；单独确认 Little Fox 目录可读。
3. 以 TMDB 862 的合法来源检查中英轨身份、来源摘要及媒体版本；若源为 HLS，先用原工作流查看轨道，再以经过整片时间轴核验的独立字幕作为新流程输入。
4. publish=false，检查 report.json、字幕内容、时间轴和真实音画同步。
5. publish=true；只在 uploaded_verified 或 skipped_verified 且真实同步抽查通过后记为首片验收完成。
6. 首片通过后，逐部审查原版欧美动画清单的来源、TMDB映射与目录，不包括未经审查的真人混合影片；逐部配置/运行，下载保存每片报告。failed 记录具体原因并继续下一部；不能把部分上传当完成。
7. 85节/V9逐课制课可以独立进行，但本次尚未取得确认版本，未新增课程产物。

这次交付为独立处理程序和模拟测试，批量队列、真实R2清单、首片上传与逐课课件仍待上述证据及运行验收。没有用模拟字幕替代影片字幕。
