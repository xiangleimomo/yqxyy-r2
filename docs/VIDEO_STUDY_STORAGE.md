# 视频精学 V1.7.6 — GPT 制作交接
## 分工
1. APP：合法公开素材的 B站 BV/P 或公开 M3U8、标题/封面/时长、英文字幕（必需）及可选中文。仅上传 Pone；en.json、zh.json（若无则不上传）、source.json。JSON 扩展被拒绝时可用内容相同的 TXT。读回逐字核验后才登记 Supabase video_study_source_tasks，管理员可查看/复制 source.json 链接。禁止携带访问密钥、登录 Cookie、临时签名链接。
2. GPT：从 Supabase 查询 stage=pending/authoring/failed 的任务；也可由用户提供 source.json 地址。读取 manifest 及两字幕，核对 SHA256、视频来源、数量、时间轴及公开使用授权。生成原始教学内容，不凭空猜测字幕。英文字幕顺序生成 cue_00001 等 ID；中英对齐使用 v1-admin-core.pair。缺中文时逐句填写 zh_by_cue。已有中文可审核修正。选择合适 CEFR、1–10 个词汇、1–5 个语法点、1–10 个测验，使用 v1-core.validate 及 V1 原有字段，保持引用一致。长视频分段教学尚未实现，不能把部分字幕冒充全片。
3. GPT 审核通过才提交 automation/video-study/outbox/<task_id>.json（每任务新增一次）。提交后将任务标为 queued；检查 GitHub Action 真实报告，成功才标 published，失败标 failed 并写简短错误。当前不启用自动 GPT 定时任务。不要把完整第三方英文/中文原字幕提交到 Git；仅提交授权 GPT 翻译、原创新教学内容及必要短引用。避免提交不必要的全文翻译，长翻译后续可扩展独立 Pone 资源。
4. GitHub Actions：通过 manifest/hash 重取 Pone，重建字幕、校验教学引用，独立写 R2 en.json、zh.json、course.json，逐个签名读回及公共读回，备份旧目录，最后写 data/video-study/catalog-v2.json。已有同 ID 课程仅在 expected_previous_path 明确匹配时才允许新版本。R2 失败不转存最终课程到 Pone，不声称上架。无 Netlify 部署。
5. APP：将新 R2 目录与已有 Supabase 课程合并，旧课程仍由旧目录管理。新 R2 课程仅由发布流程变更，APP 不直接写最终课程。任务上架状态以 R2 索引 task_id 匹配为准；中间状态由 GPT 依据任务与运行记录更新。
## Outbox 格式（占位示例，不是实际课程）
必须字段：schemaVersion=1, reviewStatus="approved", authorized=true, task_id, course_id, source_url, source_sha256, cefr, reviewNotes, words, grammar, quiz。可选 title_zh/title_en、zh_by_cue、highlights_by_cue、quiz_fallbacks、expected_previous_path。
词汇沿用 V1：id, lemma, pos, meaning_zh, frequency (high/medium/low/unknown，无法验证则 unknown), cefr, primary_cue_id, cue_ids, type。
语法沿用 V1：point_id, point_name, cue_ids 及播放器已有讲解字段。
测验沿用 V1：id,type,prompt,cue_ids,word_ids,grammar_point_ids,options,correct_option_ids；四选一必须只有一个正确答案；口语题必须有备用题。不得凭空补充源情节。
审核：语法、词汇与原文有实质关联；测验答案准确；翻译完整；不伪造 CEFR 或词频来源；明确授权；禁止把未核实素材推送到发布队列。
## 发布状态
以 Actions artifact video-study-publish-<run_id> 中 published_verified / already_published_verified 与 R2 索引为证据。仅提交 outbox 不代表已发布。

## 系列及电影分集（向后兼容）
继续使用 catalog-v2.json，不增加新目录、不修改旧课程 ID。审核 outbox 可选字段：series_id（稳定小写 ID）、series_title_zh、series_title_en、series_cover_url、episode_number（正整数，同系列唯一）、segment_start_ms / segment_end_ms（同一视频的绝对毫秒区间，须在字幕空隙划分）。每一集必须使用独立 course_id 与 source task；BV 多 P 自动记录 bvid / bili_page，跨 BV 合集请使用相同显式 series_id。影片分段仅保留完整落在区间的英文 cue，中文按区间截取；词汇、语法、测验应以分段后的 cue_00001 起始编号编制，时间轴保持视频绝对时间。原课程无需迁移，缺系列信息的课程单独成组。选择“播放本集”按区间播放；原生播放器手动拖动不视为硬性剪辑。发布流程自动更新目录，后续新增分集不需要部署。此前“长视频分段教学尚未实现”仅适用于旧版本。本地完成状态来自现有 lastSummary；不新增数据库表，跨设备系列聚合暂未实现。
