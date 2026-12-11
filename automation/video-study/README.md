# 视频精读 V2 — GitHub Actions 原始素材采集 → GPT 制课 → R2 发布

> **当前执行入口（V1.8.21 恢复阶段）：** [Dot 工作流统一规范 V2.0](../../docs/DOT_WORKFLOW_V2.md)。涉及任务登记、数据源、发布、恢复状态，以新规范和当前启用的 GitHub Actions 为准；历史内容仅供追溯，不恢复旧流程。


## 总体原则
- Pone 是原始字幕文件仓库：`source.json`, `en.json`、`zh.json` 分开存放。
- Supabase 仅负责身份、权限和个人学习数据；旧 `video_study_source_tasks` 为迁移兼容，不再作为新素材任务入口。
- Git 仓库只保存元数据请求和审核通过的教学课件 outbox；不提交完整原始字幕。
- GitHub Actions 负责从 Pone 采集、校验、打包，以及最终 R2 发布；不调用 AI API。
- GPT 负责阅读素材包、制作及审核教学内容。
- R2 保存公开正式资源以及明确获公开授权的内容收件箱；收件箱不等于上架。不触发 Netlify 部署。

## 第一阶段：GitHub Actions 从 Pone 采集原始素材
1. APP 将英文字幕、可选中文字幕分别上传 Pone，再上传 `source.json`；上传程序逐字读回验证。
2. 新管理入口由 `content-admin-inbox` 核验管理员权限及 Pone 清单，将公开授权的素材元数据写入 R2 收件箱；GitHub Actions `Process content intake` 验证并登记 `automation/video-study/inbox/<task_id>.json`。
3. ChatGPT 从 GitHub inbox 读取经核验的待制作任务元数据，向 `automation/video-study/prepare-requests/<task_id>.json` 写入一份只含元数据的请求文件。该文件不包含任何字幕正文。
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
3. 生成适合本集的 CEFR 等级、1–10 个重点词汇、1–5 个语法点、固定 10 道独立测验题；遵循现有 V1 字段及校验规则。
4. 依据本集字幕制作，不补写未出现的剧情。电影分集支持已核实的原电影资源 ID 和绝对时间轴，不得将局部字幕冒充完整影片内容。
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
- 新 Pone 上传及素材入口：`supabase/functions/content-admin-inbox/handler.mjs`（旧 video-study-source 仅兼容迁移期间旧客户端）。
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

## 用法板块：只展示语法知识点
- 单词、固定短语、词义及其收藏只进入 words / 单词板块；不得为了凑数作为 grammar。
- GPT 逐句核对现有语法课程的具体知识点目录（以用户最终审核版本为准），只选真实对应点，给出实际语境中的语法说明。不要仅按整课标题粗略关联，不得虚构 ID 或自建知识点编号。
- grammar 的 point_id 是课件内稳定 ID，供测验及收藏引用；新增 curriculum_point_id、curriculum_point_name 保存已核验的知识点唯一编号与具体名称。原有 L1-09 等格式的 point_id 可以兼容显示；普通 g01 等内部编号不作为课程编号展示。
- 新制课程须提供 grammar_reference_version: 1；此模式下每个语法点必须同时填写上述两个 curriculum 字段、explanation_zh 和原始 cue_ids。没有精确对应点的句子不列为语法点。旧课程仍兼容加载，未核验条目标记“语法知识点待核对”，不自动分配编号。
- 可选 focus_text / focus_texts 只标示在原句中真实出现的语法结构，不根据词汇列表自动高亮。原句可跨连续 cue，时间轴保持不变。

## 单词、跟读及测验移动端
- 单词和短语统一进入 words；默认重点单词、短语及收藏均可展示。CEFR 与考试标签仅使用已核验数据，未定级不推测；考试词表没有标签不自动归类。
- 跟读复用原声、录音、回听、自动流程；显示文字匹配度而非专业发音评分。
- 单词配对由本课词汇动态生成，最多10个无重复歧义词条，每轮最多5组；收藏复习和原课程综合测验保持独立。

## 正式测验题量（强制）
- 每节新制或重新发布的课件必须提供10道独立题目，各题有不同题干、明确考查目标、原文证据与解析；不得改写同一道题凑数。词汇、语法、内容理解等根据本课实际教学内容设计，不强制十种题型。
- 配对题（含多组配对）只算一道题；口语备用题只替代原题，不另计；错题重练不增加正式题量。
- 发布程序校验10道题、唯一ID、规范化后不同题干、四选一选项不重复。语义重复及答案正确性由GPT制课审核确认。
- 历史课件仍可正常读取，显示真实题量并提示未满10道；不得在APP运行时机械复制题目填充。补齐审核后重新发布R2。
- 单词配对是独立练习，显示组数而非正式测验题数。

## 横屏学习全屏
- 从原生播放器全屏按钮或课程标题栏进入，沿用同一播放实例，不重新加载视频。Android 沉浸横屏退出及系统返回恢复原课程。
- 字幕语言独立保存：双语、英文、中文、无字幕。无字幕时释放字幕区。左侧语速、四档字号、单句循环；底部上一句/下一句与收藏。原始英文及中文各按播放时钟查询；不强制拼接。
- B站普通 iframe 若没有可靠原生联动，不进入学习全屏；不冒充支持。竖屏布局保持原样。

## 动画大电影分集（Android 1.8.16）

一部影片沿用光影课堂现有且已授权的影视资源 ID（R2 统一影视目录中的正式 tmdb-movie-ID）；电影未公开时仍可制作、审核并预存已获公开存储授权的课件，但不可进入公开课程大厅，不要另建电影、复制临时 M3U8 或切割视频。所有分集在现有 R2 `data/video-study/catalog-v2.json` 中使用同一个 `movie_resource_id`、同一个 `series_id`、独立的 `vs-...` 课程 ID、`episode_number`、`segment_start_ms` 和 `segment_end_ms`（绝对毫秒）。正式包 `media.movie_resource_id` 与目录一致，`media.segment_start_ms/end_ms` 与目录一致，`course.series_id` 与目录一致；字幕及测验引用仍遵守原课程规范。发布工具接受 reviewed outbox 的 `movie_resource_id`，不会把素材中的临时直链写进正式包。客户端通过原电影播放入口取得当前线路，片源变化仅在原影视资源管理。先验证独立课件与字幕对象，再更新既有目录；不另建目录，不触发 Netlify。先核实电影剪辑版本与字幕时间轴一致。没有实际授权影片 ID 或正确字幕时不要上架。R2 公开桶中的未列入索引对象并非私密文件，只有经审核及明确授权的素材才允许预存。

### 电影系列批量发布
- 电影素材清单的 `meta.video` 可使用 `{"type":"movie","movie_resource_id":"真实电影资源ID"}`，不要求 M3U8；正式 outbox 的资源 ID 必须与素材清单一致。旧 B 站与 HLS 清单继续兼容。
- 在 R2 发布工作流的 `outbox_path` 输入 `series:film-tmdb269149` 可按集数顺序重试该系列已提交的所有正式 outbox。仅处理现有文件，缺失课件不会自动生成；遇到错误停止并记录已完成项。
- Push 触发按整个 push 的提交范围读取新增或修改的 outbox，避免多提交批量推送遗漏。保留原有审核、SHA256、目录备份和读回校验。

### 电影资源未上架时的无阻塞交接
- Dot 不再等待旧数据库记录才制课或提交 outbox。原电影资源已存在、授权及字幕版本核对无误后，继续完成素材清单与审核课件，照常提交 main。不要为解除课件阻塞擅自发布原电影。
- Actions 复用原有正式 revision 路径上传并读回 en.json、zh.json、course.json；以 R2 v2 统一公开目录核实原电影可见。若未公开或目录查询失败，只报告 `staged_verified`，不修改公开课程索引，不展示给学生；这不是正式上架，也不代表线路实际可播放。
- 原电影经管理员正常登记、通过 GitHub Actions 发布 R2 目录且版本/播放条件核对通过后，再重试同一系列 `series:<series_id>`；复用已验证的相同 revision，不重复制课、不重复写已有对象，再更新 catalog-v2.json。既有课程的离线状态不会被擅自改变。
- 混合批次报告 `partially_published_verified`，每集分别返回真实状态。仅 `published_verified` / `already_published_verified` 表示已进入公开目录；`staged_verified` 表示预存成功、等待电影公开条件。

## 统一公开资源规则（R2 v2）
- R2 为唯一公开内容权威：影视 `data/movie-library/v2/index.json`、精学 `data/video-study/catalog-v2.json`、阅读 `data/reading/v2/index.json`、公告 `data/announcements/v1/index.json`。旧数据库和快照仅保留迁移兼容，不得再恢复旧 Supabase → R2 定时同步。
- 管理员通过鉴权入口提交明确获公开授权的请求，写入 `data/content-intake/v1/{movie,source,reading,announcement}/`，不写入公共内容数据库。GitHub Actions `Process content intake` 默认预检，显式 apply 才执行正式发布、读回校验和回执；原始字幕由 Pone 保存。收件箱不等于公开上架，禁止写入用户身份、密钥、私有草稿或未授权内容。
- 新素材任务由 Actions 校验 Pone 原始文件，登记 GitHub `automation/video-study/inbox/<task_id>.json`。Dot 仅以 GitHub inbox、已审核 outbox 和 R2 正式索引判断制作、发布状态；原 ID 不变，不重复制课。旧 Supabase 任务表不是新任务来源。
- 正式精学和整片字幕仍由独立的 GitHub Actions 校验、发布并读回 R2。只有 published_verified 或 already_published_verified 表示正式上架。
- 历史维护冻结已部分解除，当前状态见下节及统一规范；Dot 仍须用户通知恢复。旧数据库表暂时保留，不删用户数据，不启用旧同步。

## 恢复运行（V1.8.21 已实机确认）
- 恢复新版 `Video Study reviewed course to R2`、`Publish original full-film subtitles to R2`、`Little Fox V2 Reviewed Outbox to R2`。只处理审核通过的源或课件；代码调整不触发重复发布。
- `Process R2 content intake` 每小时第12、42分钟检查 R2 原始素材收件箱、验证 Pone 并登记 GitHub inbox；无任务不写 GitHub。电影、阅读、公告的正式变更仍按请求 ID 手动 dispatch，显式 apply=true；版本冲突不覆盖。工作流文件更新仅触发预检。
- 旧 Supabase → R2 同步、旧目录导出、旧 AI 课程生成、历史批量修复继续暂停；旧表因旧网页兼容暂保留。Netlify 不部署；APK 仅显式授权构建。
- Dot 恢复时只读新 GitHub inbox 与 R2 正式目录；原始素材登记、制作、审核、正式发布与读回验收分开。不得向旧 Supabase 内容表写入，不得手动写正式 R2，不得自动新增电影。

## 课程检测与定向补发布
发布后 `Reconcile reviewed courses with R2` 扫描全部 GitHub outbox 和 R2 正式索引，区分缺课件、缺原片、冲突及已下架状态。查看 `video-study-inventory` 报告；漏触发的已审核课程可用 `outbox_path=course:<course_id>` 定向重试。已下架课程返回 `offline_preserved`，不算发布成功。见统一规范第8节。

### 漏发布自动补偿
每小时第37分钟原发布工作流检查所有审核 outbox，最多12项缺失且合规的课程按同一发布锁补发并实际读回；逐项失败报告，不因单个异常阻断其他课程。无任务不写目录。手动填写 `pending` 也可运行。保留主动下架与缺资源拦截，详见统一规范第9节。

## 自包含 V2 课程包（新默认）
新制作采用统一规范第10节：把原管理员登记的课程元数据、媒体来源和 Pone 原始轨道清单嵌入 `source_manifest`，提供 `schemaVersion:2`、`source_sha256`、`catalog_metadata` 和原教学字段。无需 APP 预上传、独立 Pone manifest 文件、R2 source inbox 或 GitHub inbox。原有 V1 包继续按远端 manifest 验证。正式课件由 Actions 生成，目录自动登记；原片正式资源校验、审核、授权及不可变修订保护不变。管理员上传仅作为可选采集入口。

## 动画大电影：共享原片 ID（无视频直链）
新 V2 包 `source_manifest.meta.video` 为 `{type:'movie',movie_resource_id:'tmdb-movie-<id>'}`，不含 url；顶层 movie_resource_id 可省略，发布器自动继承并写正式目录和 media。APP 复用原电影当前播放线路，课件只记录系列、集数和绝对时间。详见统一规范第11节。Pone 原始字幕轨道仍需有效 URL/哈希，不能与视频 URL 混淆。

### V3 teaching annotations (additive)

V3 refers to the teaching content, not a breaking source protocol or a new
storage/publishing route. Keep the existing V1/V2 `schemaVersion`, the original
legacy teaching/quiz sections, and all subtitle IDs and absolute times. Add the
optional `learning_v3` object containing these arrays:

| Array | Fields in addition to source anchor |
| --- | --- |
| `words` | `lemma`, `cefr` (A1–C2), `ipa`, `pos`, `meaning_zh` |
| `phrases_usage` | `expression`, `school_level` (小学、初中、高中、拓展), `explanation_zh` |
| `grammar` | `point_name`, `school_level` (小学、初中、高中、拓展), `explanation_zh` |

For every item provide the exact `surface` found in the original English
subtitle and `cue_ids`, listed in order. Multi-cue references must be contiguous;
the publisher derives `example_en` and `example_zh` from those exact cues.
If examples are supplied in the outbox, they must be identical to the generated
examples. Review the context, labels, IPA and explanations before submitting;
automatic validation confirms anchors and labels, not the linguistic judgment.
An explicit `version: 3` is accepted and always emitted. Arrays may be empty
when inapplicable, but the block may not be entirely empty. Do not pad for quotas.
The existing app keeps reading its original sections; showing the additional
arrays and filters in its interface requires separate client support.

For incremental upgrades of a published course, reuse its original task/outbox
identity and add `enrichment_only: true` plus its exact current
`expected_previous_path`. The publisher compares the complete previous course
object except the additive block and the two revision-specific subtitle paths;
the old English and Chinese object bytes must remain identical. The original
catalog row's metadata is preserved. Review and resolve a failed comparison
without overwriting the course or relaxing the immutable-field check. Successful
publication uses the existing Actions and R2 paths and verifies all objects and the index.
