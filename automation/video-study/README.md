# 视频精读 V2 — GitHub Actions 原始素材采集 → GPT 制课 → R2 发布

## 总体原则
- Pone 是原始字幕文件仓库：`source.json`, `en.json`、`zh.json` 分开存放。
- Supabase `video_study_source_tasks` 只保存任务元数据、Pone 清单地址、SHA256、字幕数量和状态；不保存字幕正文。
- Git 仓库只保存元数据请求和审核通过的教学课件 outbox；不提交完整原始字幕。
- GitHub Actions 负责从 Pone 采集、校验、打包，以及最终 R2 发布；不调用 AI API。
- GPT 负责阅读素材包、制作及审核教学内容。
- R2 只保存正式课程文件和目录；不触发 Netlify 部署。

## 第一阶段：GitHub Actions 从 Pone 采集原始素材
1. APP 将英文字幕、可选中文字幕分别上传 Pone，再上传 `source.json`；上传程序逐字读回验证。
2. Supabase 只登记 `task_id`、`course_id`、标题、`source_url`、`source_sha256` 和字幕数量。
3. ChatGPT 从 Supabase 读取待制作任务的元数据，向 `automation/video-study/prepare-requests/<task_id>.json` 写入一份只含元数据的请求文件。该文件不包含任何字幕正文。
4. 新请求文件提交到 main 后，自动触发 `.github/workflows/video-study-prepare.yml`。
5. Actions 根据请求地址下载 Pone 的清单及中英文字幕，校验：
   - Pone 域名及文件地址；
   - 清单 SHA256、任务编号、课程编号和标题；
   - 英文/中文字幕 SHA256、字幕数量和时间轴；
   - 双语时间轴对齐情况。
6. Actions 将原始文件、完整 `prepared.json`、稳定 cue ID 的 `aligned.json` 和便于阅读的 `aligned.txt` 打包成 GitHub Actions Artifact：`video-study-prepared-<run_id>`，保留 7 天。
7. GPT 通过 GitHub Actions Artifact 下载该素材包。此阶段不写 R2、不调用 AI API、不修改 Supabase 字幕数据、不触发 Netlify。

手动重跑：GitHub Actions → Video Study collect Pone source for GPT → Run workflow，填写已有请求文件路径 `automation/video-study/prepare-requests/<task_id>.json`。

## 第二阶段：GPT 制作课件
1. 以 Artifact 中的 `prepared.json`、`aligned.json` 和 `aligned.txt` 为本课唯一字幕依据。
2. 保留英文 cue ID 和时间轴；中文未对齐的 cue 必须核验或补译，不能猜测。
3. 生成适合本集的 CEFR 等级、1–10 个重点词汇、1–5 个语法点、1–10 个测验；遵循现有 V1 字段及校验规则。
4. 依据本集字幕制作，不补写未出现的剧情。当前长视频分段教学尚未实现，不得将局部字幕冒充完整影片内容。
5. GPT 审核通过后，提交 `automation/video-study/outbox/<task_id>.json`。该文件只放课程教学数据和必要的短引用，不放完整原始字幕。

## 第三阶段：GitHub Actions 发布正式课程
1. `.github/workflows/video-study-publish.yml` 只在新增审核 outbox 或手动重跑时执行。
2. 发布程序通过 source URL 和 SHA256 重新读取 Pone 原始字幕，重新对齐并核验 GPT 教学数据引用。
3. 独立写入 R2 的 `en.json`、`zh.json`、`course.json`，逐个读回验证。
4. 备份旧目录索引，最后更新 `data/video-study/catalog-v2.json`。
5. 以 Actions Artifact `video-study-publish-<run_id>` 的 `published_verified` 状态和 R2 索引为正式发布依据。仅提交 outbox 不代表已上架。

## Outbox 格式
必须字段：`schemaVersion=1`、`reviewStatus="approved"`、`authorized=true`、`task_id`、`course_id`、`source_url`、`source_sha256`、`cefr`、`reviewNotes`、`words`、`grammar`、`quiz`。可选 `title_zh/title_en`、`zh_by_cue`、`highlights_by_cue`、`quiz_fallbacks`、`expected_previous_path`。

- 词汇沿用 V1：`id, lemma, pos, meaning_zh, frequency, cefr, primary_cue_id, cue_ids, type`。词频无法核验时使用 `unknown`。
- 语法沿用 V1：`point_id, point_name, cue_ids` 及播放器已有讲解字段。
- 测验沿用 V1：`id,type,prompt,cue_ids,word_ids,grammar_point_ids,options,correct_option_ids`；四选一只有一个正确答案，口语题必须有备用题。
- 不伪造 CEFR 或词频来源；题目必须有本集字幕证据。

## 现有程序
- Pone 上传：`supabase/functions/video-study-source/handler.mjs`
- 素材校验协议：`supabase/functions/video-study-source/protocol.mjs`
- 第一阶段采集：`automation/video-study/prepare.mjs`
- 第一阶段工作流：`.github/workflows/video-study-prepare.yml`
- 第三阶段发布：`automation/video-study/publish.mjs`
- 第三阶段工作流：`.github/workflows/video-study-publish.yml`
- 单元测试：`node --test tests/video-study-prepare.test.mjs tests/video-study-pipeline.test.mjs`

## 运行边界
- 第一阶段只运行 GitHub Actions 临时计算并生成 Artifact；不触碰 R2、Supabase 字幕正文或 Netlify。
- 第二阶段由当前 ChatGPT 对话读取 Artifact 并制作课件；GitHub Actions 不会自动调用 ChatGPT。
- 第三阶段只由审核通过的 outbox 触发 R2 发布。
- Artifact 默认保留 7 天；GPT 应在保留期内下载并完成课件制作。

## 原始双字幕轨道（V1.7.9 起）
- 原始英文为主轨，中文为独立副轨，两者分别根据同一个视频时间查询，不再把短暂时间重叠的中文字幕全文反复复制。
- R2 的 en.json / zh.json 保持原始文本和毫秒时间轴；已有中文原轨时，GPT 的 zh_by_cue 只供教学，不改变中文播放轨道。仅英文素材才生成独立 GPT 翻译轨。
- course.json 的字幕行保留英文 cue ID 与原始时间；中文字段仅供静态预览/教学引用。中文预览每个原始 cue 至多分配给最大重叠的一个英文行，不能视为语义对齐。
- APP 当前播放行的中文根据视频当前时钟独立刷新，即使英文 cue 未变化也更新；没有有效中文时留空。其他行仅展示静态预览。原始中文读取失败时明确提示，不复用错误的旧对齐结果。
- GPT 的完整句用法与跟读可引用连续原始 cue IDs；原始轨道不改写。保留旧课件引用和收藏 ID。
