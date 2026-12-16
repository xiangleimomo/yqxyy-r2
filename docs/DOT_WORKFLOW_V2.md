# Dot 工作流统一执行规范（V2.0 · R2 单一公共内容源）

适用：Little Fox 日常增量课件、电影整片字幕、电影分集精学、B站视频精学、其他已支持的视频精学任务。生效依据：APP V1.8.21 已通过用户实机验收，GitHub 新发布工作流已经恢复；Dot 仍由用户通知恢复。本文优先于旧任务提示词中关于资源来源、任务登记和发布的冲突内容；不改变用户已审核的教学标准、授权范围和任务优先顺序。此规范不是新增任务或授权，也不自动恢复 Dot。

## 1. 各平台职责（不可跨界）

| 平台 | 职责 |
|---|---|
| R2 | 唯一正式公共内容源，资源与课程索引、课件、字幕、公开授权的内容收件箱 |
| GitHub | 源码、规则、元数据 inbox / prepare-request / 已审核 outbox、验收报告 |
| GitHub Actions | 验证来源、打包、正式发布 R2、读回验收 |
| Pone | 经授权的原始字幕和素材文件 |
| Supabase | 账号、权限、个人业务数据；旧公共内容表仅用于未升级网页的兼容，不是任务或发布依据 |
| Dot/GPT | 按既有任务制作、核查、提交、跟踪验收，不代替正式发布器 |
| Netlify / APK | 只在业主明确授权时部署或构建；日常内容更新不触发 |

R2 公开基址：https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/
- 影视：data/movie-library/v2/index.json（唯一正式影视目录，详情按 detail_path 读取）。
- 精学：data/video-study/catalog-v2.json。
- 整片原始字幕：data/video-study/movie-tracks/<movie_resource_id>/bundle.json。
- Little Fox：data/series-list.json、data/<seriesId>/episodes.json 及同系列正式课件文件。
- 阅读：data/reading/v2/index.json；公告：data/announcements/v1/index.json。
- 旧静态影视系列文件仅作展示/旧 ID 兼容，不是另一份正式资源库。

## 2. 恢复前的任务盘点

1. 读取 main 最新本规范、R2_CONTENT_AUTHORITY.md、对应任务 README、既有用户审核的课程制作标准和现存任务记录。
2. 对每个既有待办核对 GitHub inbox、prepare-requests、outbox、Actions 报告和 R2 正式索引；以实际读回为准，不依据旧聊天中的“已完成”字样或旧 Supabase 状态。
3. 分类：待素材、待制作、待审核、待发布、预存待条件、发布已验证、失败待修复。已发布且一致的项目跳过；已完成课件但未发布的仅补发布或补关联；已有审核包不重做。没有任务或证据不足时如实报告，不制造任务。
4. 同一电影系列只允许一个正在制作/发布的批次；同一 Little Fox 新 C-ID 一次只提交一个正式 outbox。先完成当前项读回，再按原有任务顺序继续。不同来源的任务不互相覆盖，禁止以并行推送造成 main 冲突。

## 3. 视频精学素材进入 GitHub

- 新 APP 经管理员鉴权提交授权原始素材，原始 en / zh / manifest 分开上传 Pone，元数据进入 R2 source 收件箱。Actions “Process R2 content intake” 每小时第12、42分钟核验 Pone 并登记 automation/video-study/inbox/<task_id>.json。
- 只有合法且经过用户授权的原始素材才能上传。未经授权的素材、用户资料、凭据、私人草稿不得放入公开 R2、Pone 或 GitHub。禁止上传整部影片文件、重新托管影片或拼接分集字幕冒充整片字幕。
- Dot 从 GitHub inbox 读取任务，不再查询 video_study_source_tasks。已有用户授权的 Pone 电影素材和已审核 outbox 可以继续使用，核验原始清单、来源和哈希，无需强制经 APP 再提交一遍。
- 需要 prepare 时，由真实任务生成 automation/video-study/prepare-requests/<task_id>.json：schemaVersion:1、kind:"video_study_prepare_request"、authorized:true、task_id、course_id、title_zh、source_url、source_sha256、en_count、zh_count；字段从真实任务复制，不编造。
- “Video Study collect Pone source for GPT” 自动采集或按请求路径重试；读取 video-study-prepared-<run_id>（保留7天）中的 prepared.json / aligned.json / aligned.txt。素材过期就重跑原请求，不能凭空补字幕。

## 4. 电影精学：原片、整片字幕、分集三者独立

- 正式电影身份 tmdb-movie-<TMDB ID>；只依据 R2 影视目录确认原片及关联。一个 TMDB 电影对应一个正式 ID。不得新增重复电影、修改电影分类、替换原播放线路或通过写旧数据库绕过阻塞。未找到正式原片，列明片名、TMDB ID 和待管理员处理事项；在授权、原始字幕版本已核验时可完成课件及预存，但不得冒充正式上架。
- 整片字幕使用原始独立 EN/ZH 时间轴，明确正片/片尾覆盖范围、版本、字幕条数；绝不拼接分集或为了对齐改写原轨。原始字幕一旦验收即可独立登记 automation/video-study/movie-subtitle-sources.json（唯一 movie_resource_id；直接登记 authorized:true、reviewStatus:"approved"、task_id、source_url、source_sha256、en_count、zh_count、coverage，或引用已授权审核的 source_outbox）。保留其他电影注册项。Actions “Publish original full-film subtitles to R2” 发布并核验 bundle.json；核对完整原轨、ID、条数、哈希、覆盖范围，不需要等全部分集制作完。
- 电影先按真实剧情划分完整片段，再按原始绝对毫秒时间制作分集课件。同一影片沿用既有 series_id；新系列按 film-tmdb<TMDB ID>，已有分集沿用原 course_id，新增分集按已有规则 vs-film-tmdb<TMDB ID>-epNN。所有分集保持同一 movie_resource_id、明确 episode_number / segment_start_ms / segment_end_ms；不切割、重新上传视频。
- B站源身份 BV+分P；新任务采用 vs-bili-<小写BV>-p<分P>，已发布 ID 不改。电影素材主任务与分集课程 ID 区分，分集任务身份依现有协议派生。其他 HLS/儿童动画精学只使用已支持且经授权的来源，不自行发明新目录、协议或把 TV 剧集冒充电影。
- 课程内容沿用现有审核标准：面向中国中小学生；词汇、短语、语法按用户既定范围及原文证据；词条首次出现及引用、语法知识点编号、字幕时间、翻译、跟读和测验结构严格按已审核规范。视频精学每节10道独立题，按用户已确认的题型与备用题规则及当前校验器，不机械凑题、不套用 Little Fox 五题标准；未核实的词频、CEFR、语法编号不杜撰。
- 使用真实校验通过的 reviewed outbox：automation/video-study/outbox/<task_id>.json；保留原始授权、真实源 SHA256、审核状态和课程/分集字段。完整原始字幕不入 Git。发布器自动构建正式 en.json / zh.json / course.json；不手写正式 R2 对象。
- “Video Study reviewed course to R2” 自动处理审核 outbox；失败时按原 outbox 路径重试，电影可按 series:<series_id> 批量顺序重试。不重做已验收课件、不重复提交触发、不强制覆盖。正式状态仅 published_verified / already_published_verified，另核对 R2 catalog-v2.json 与实际三个资源文件的 ID、时间、字幕及课程数据。staged_verified 表示预存未上架；partially_published_verified 需逐集核对，不能当整部完成。整片字幕独立以 full_film_subtitles_verified 及 R2 bundle 读回为准。

## 5. Little Fox 日常更新

- 使用现有 “Little Fox Collect Handoff for ChatGPT”（工作日北京时间15:03；15:13、15:23恢复检查）。采集器读取官网发布、验证源数据与 C-ID；以当前启用代码及真实 R2 集数连续性为准，不启动旧 AI 日常生成器、不擅自变更 C-ID 搜索策略。
- 读取 automation/littlefox-daily/inbox/YYYY-MM-DD.json 的已验收素材包信息，及时获取 littlefox-source-<run_id> Artifact（保留1天）。ready_for_chatgpt 才制作；already_published 跳过；blocked / awaiting_video 如实报告并按原采集器重试；no_release_detected 不编造课程。
- 按 Little Fox 原有课程及分级标准制作阅读、词汇、字幕关联与 Quiz。Quiz 遵循 docs/LITTLE_FOX_QUIZ_V2_STANDARD.md 与当前分级政策（不是视频精学十题制；不为原本不设 Quiz 的等级擅自补题）。保留官方 C-ID、绝对 episodeId 与来源证据。
- 单个新课件提交 automation/littlefox-daily/outbox/Cxxxxxxx.json；schemaVersion:1、reviewStatus:"approved"、status:"ready_for_publish" 及完整既有 schema；由 “Little Fox V2 Reviewed Outbox to R2” 执行。不要复用旧 publish-request.json 的修复参数，日常不得 forceRepublish、repairVideo、repairStorybookIndex 或补历史缺集，除非该项明确获准。每次核验报告、R2 episodes.json 及对应课件；published_verified / already_published 仍需核实真实数据后才完成。
- 旧 “Little Fox Daily Incremental Course to R2” 是暂停的历史工作流，不使用外部 AI API，不恢复旧机制。历史批量修复另行授权。

## 6. 正式资源变更、错误及验收回执

- 管理员的影视、绘本、公告编辑需通过新管理入口产生授权 R2 请求。当前仅按确切 content_kind + content_request_id 走 Process R2 content intake 手动 apply=true；先预检，版本冲突停止、刷新核对。Dot 不得替管理员批量上架或擅自 apply 非自身明确获准的资源变更。定时收件仅登记源任务，不发布公共目录变更。
- 网络/素材丢失、哈希错误、版本冲突、授权不明、目录缺失均报告具体阶段和证据，不猜测、不伪造成功、不删除旧资源、不改用户个人数据、不进行无界重试。可安全重试同一已有请求；涉及业务数据或代码修复另报用户。
- 每轮汇报：任务类型、电影/系列名称、正式 ID、原始字幕 EN/ZH 数量和覆盖、课件计划/已制作/已审核/正式发布/预存/失败数量、重复跳过数、Actions run URL、实际 R2 路径和读回结果、剩余任务及原因。状态必须可追溯，不只写“全部完成”。
- 仅在 GitHub Actions 成功且 R2 实际读回一致时向用户报告正式发布；没有验证就标注未验收。不会因为修改文档或课程资源而触发 APK 构建、Netlify 部署或恢复旧 Supabase 同步。当前网页未升级，旧内容表保留兼容，禁止清表、复启旧同步及使用旧内容表作为生产权威。

## 7. 恢复声明

本规范只统一工作规则，不主动恢复任何 Dot 定时任务、不触发新的内容发布。收到用户恢复通知后，先更新现有任务指令，再逐个复核任务状态、按原有优先级恢复。旧提示词与本规范冲突之处以本规范为准；教学细则以用户此前确认的标准及当前 schema/校验器为准，不任意修改。

## 8. 发布检测与漏触发补偿
每次视频精学发布结束后，`Reconcile reviewed courses with R2` 全量读取 GitHub outbox 与 R2 影视、精学正式索引（只读），输出 `video-study-inventory` 报告。`published_indexed` 仅代表目录身份匹配，不替代文件读回；`pending_publication` 表示已有审核文件但不在 R2 正式目录，`blocked_movie_not_in_r2` 表示缺正式原片；`offline_preserved` 不得重上架；`published_identity_conflict`/`duplicate_outbox_identity`/`invalid_or_unapproved` 需核对，不得强制覆盖。若本次 push 未触发或漏检，按报告的准确 ID 手动运行原发布工作流，outbox_path 可填写 `course:<course_id>`、原 outbox 路径或 `series:<series_id>`，无需重做课件。发布仍依 R2 实际读回确认，审计不写 R2、不新增电影、不自动重发历史课程。

## 9. 自动补偿闭环
正式课件由原 push 发布路径及时上架；同一个发布工作流每小时第37分钟自动对照 GitHub 已审核 outbox 与 R2 正式目录，补发缺失的合规课程。每轮最多12项，轮换批次避免异常项长期阻塞其他项；已有正式索引、主动下架、冲突、缺原片及不合规课程不自动覆盖或绕过。失败单独报告，继续其他安全项目。无待发布项时不写正式 R2。手动 `outbox_path=pending` 可立即补偿，仍使用原发布器及真实读回。此机制只针对视频精学，Little Fox 继续使用既有独立发布规则；整片字幕继续独立发布。不得将缺原片或无授权误称技术故障或自动创建资源。

## 10. 自包含课程包直发（替代管理员预登记）
用户确认：管理员不必先在 APP 新增或上传课程。Dot 对已有授权、真实素材可直接制作完整的 V2 outbox（schemaVersion:2），由 GitHub Actions 根据课件包建立正式 R2 课程目录记录。管理员的 APP 上传、R2 source inbox、GitHub inbox、prepare artifact 仅为可选素材采集入口，不是发布前置条件。新包必须携带 canonical `source_manifest`（原 V1 素材协议，含 meta.course_id、title_zh/title_en、category、cefr_hint、cover_url、duration_seconds、video，以及 EN/ZH Pone 原始轨道 URL、SHA256 和 count），`source_sha256` 为 SHA256(JSON.stringify(source_manifest))，`task_id` 按原协议根据 meta 与轨道哈希计算。`source_url` 可选；不需要先上传独立 manifest，也不查询管理员任务。另需 `catalog_metadata:{featured:false,sort_order:0}`（可按既有明确设置调整，已有课程保留原目录设置）、最终 cefr、教学字段和原审核/授权字段；发布状态由 Actions 自动生成，不接受任意状态覆盖。电影课程还需 series_id、集数、绝对时间及正式 movie_resource_id；B站按 BV+分P 规范 ID。原始轨道仍在 Pone，不把正文提交 GitHub。V1 outbox 继续兼容；不得重做现有68份已发布课件或修改其 ID。新的 V2 包经哈希、来源、教学、资源关联校验后直接由原发布器写 R2 三个对象及目录，自动补偿也识别 V2。缺真实正式原片仍报告，不擅自新增或上架影视资源；不是要求管理员预上传课程。

## 11. 动画大电影课件不使用独立播放地址
电影精学的原片已由光影课堂/动画大电影统一管理，Dot 无需寻找、填写、提交任何实际 M3U8、MP4 或临时播放直链。V2 `source_manifest.meta.video` 只写 `{ "type":"movie", "movie_resource_id":"tmdb-movie-<真实TMDB ID>" }`；不写 url。顶层重复 movie_resource_id 可省略；如保留必须一致。GitHub 从 manifest 自动提取该 ID，校验 R2 正式影视目录，生成课件 media.movie_resource_id、目录关联及分集绝对毫秒时间。APP 通过现有原电影播放入口实时获取当前线路，共用原片，不增加第二份电影资源。片源改变只维护原电影；课程无需更新。电影系列/集数/绝对时间必须真实且与字幕版本对应。Pone 字幕轨道 URL 与视频播放地址不同，仍须按原协议验证。B站/HLS 课件仍用各自真实媒体来源。不得因为电影课件没有视频直链而阻塞，亦不得把不存在的电影或无授权内容自动发布。


## 10. Little Fox 工作日增量：官方 Quiz 与视频后补（2026-12-14 用户确认）

仅适用于 Little Fox 自本日起新增课程，不追溯覆盖已发布 Quiz、不改变电影/B站精学标准。与本文旧 Little Fox 规则、旧 Quiz 出题规则冲突处，本节优先；其余 V2 教学、授权、身份、顺序、备份和 R2 读回要求不变。

- 每周一至周五北京时间 15:30 由现有 Little Fox 每日课程同步任务执行；保留现有官方采集器及其 15:03/15:13/15:23 恢复检查。核验当天实际更新、官方 C-ID 与集数，不重复制作。
- Quiz 改用经授权可用于本平台的同集官方 Quiz 原题（2026-12-14 确认的样本为五题、每题三选项）。保留官方题目、选项、顺序、正确答案，不要求四选一、不另造第四项、不调换正确答案分布、不用 GPT 自行出题替代缺失官方题。按实际官方题量和选项结构转换到兼容 schema；GPT/Dot 仅补充具体中文解析、核对本集原文依据和格式。原本不设 Quiz 的课程不强加；应有 Quiz 但授权素材暂缺时单独标记待补，不虚构、不阻塞其他可独立发布的模块。
- M3U8 不再作为非视频素材采集、课程制作及非视频模块上架的前置条件。Dot 不自行获取受限视频地址；用户负责提供有权用于本平台播放器的 M3U8。Read、Word、已授权字幕、故事书及官方 Quiz 按现有规范独立制作并经审核提交，正式发布仍仅通过 GitHub Actions 写入 R2。缺视频时明确 videoStatus=awaiting_user_video、Watch 未开放，不填假 URL、不复用别集或试看地址。课程保留原 seriesId、episodeId、C-ID；不得让缺视频造成后续新集的编号错位。用户提供地址后，按同一课程身份执行独立视频字段补充，开启 Watch；不重做、不覆盖其余课程内容和学习记录。
- 现有采集器、outbox 发布器、Quiz 校验器及各端播放器兼容性须与本节一致后方可正式写入 R2。若仍有旧版 video/四选一硬门槛，非视频素材与审核成果先保存到既有受控工作区，报告准确阻塞文件和待修复项，不伪称发布，不修改生产索引来绕过校验。只调整 Little Fox 必要的兼容环节；不启动旧 AI 工作流、不修改旧 Supabase、不构建 APK、不部署 Netlify、不批量返工历史课件。正式完成以 Actions 报告及 R2 读回为准，日报区分其他模块已发布、待视频、待官方 Quiz、实际失败。

### 10.1 单一负责人模式
Dot 是 Little Fox 工作日增量的唯一任务负责人，负责发现更新、获取授权素材、制作、审核、提交、跟踪 GitHub Actions 及 R2 读回验收。GPT 或其他工具只是 Dot 可自行使用的辅助能力，不设独立人工交接或等待 GPT 确认的节点。现有定时采集器作为可复用的技术辅助及缓存，不另设人工交接；当素材包缺失、延迟或仅因缺视频未交接时，Dot 应在授权范围内继续独立处理非视频素材或使用现有兼容采集工具，不能将等待定时采集视为任务完成。保留既有采集任务，直至替代链路测试通过，避免遗漏更新。GitHub Actions 是唯一正式 R2 发布器，负责确定性校验、备份、上传、读回，不承担 AI 出题或自动解析视频。用户仅负责提供授权 M3U8；非视频模块独立上架，视频后补。Dot 按实际状态闭环汇报，遇旧代码不兼容时记录具体故障，保留已完成成果，不绕过生产校验。其他课程标准和权限不变。

### 10.2 新增课件及独立视频补充协议

现有 outbox schemaVersion:1 增加 coursePolicy:"official_quiz_deferred_video_v1"、publicationAuthorized:true（真实授权）、videoStatus:"awaiting_user_video"。官方 Quiz 已核验时写 quizStatus:"available"、sourceVerification.officialQuiz:true、quiz:{source:"official-quiz",sourceContentId:"当前C-ID",questions:[...]}；保留官方题、选项、顺序、答案，沿用 question/options[{key,text}]/answer/explanation/evidence。具体中文解析与本集真实段落证据保持；无对应段落时仅使用 evidence:{sourceContentId:"当前C-ID",source:"official-quiz"}，不得编造原文。格式校验不等于官方来源复核；Dot 须逐题审核原始授权素材。缺 Quiz 时 quiz:null、quizStatus:"awaiting_official_quiz"（适用课程）或 "not_applicable"（原本无 Quiz）。历史编辑型 Quiz 仍执行旧校验。

采集器复用 R2 连续 C-ID 并核对官方目录标题和集数，不打开播放器、不解析 HLS。无视频的新课件正式发布状态 published_without_video_verified，video.hlsUrl=null、sourceUrls.video=null、modules.watch=false、videoStatus=awaiting_user_video，其他已审核模块正常上架。已有待视频课程算入连续集数。

用户提供有权公开分发的 M3U8 后，Dot 新建或修改 automation/littlefox-daily/video-supplements/Cxxxxxxx.json（见该目录 README），触发同一发布 Action；仅更新对应集的 episodes.json 视频字段及 Watch，备份与读回，状态 video_supplemented_verified。重复请求幂等，替换不同已有地址须明确 replaceExisting:true。禁止把凭据、签名 token、私有链接写入公开 GitHub/R2；此类链接须走受保护授权播放入口。发布器不会自行请求或解析 HLS，终端播放另行验收。手动 workflow_dispatch 默认 dry-run，可选 course 或 video_supplement、C-ID 和 publish；旧 repairVideo 自动解析路径不再使用。不得触发 Netlify/APK。

## 11. Little Fox 字幕时间轴与视频后补验收（2026-12-14）

本节只适用于 Little Fox；不改变电影、B 站或 Quiz 发布。与旧流程中直接把官方 XML 时间用于完整视频的做法冲突时，以本节为准。

1. 逐集读取同一官方播放器 `contents_info` 的 `fc_id`、`video_url`、`title_time`、`play_time` 和 `play_subtime`；后三项以秒计。以 C-ID 核对官方原 XML、课程和平台实际播放版本。只在受控工作环境比较 URL，公开记录只写指纹，严禁向 GitHub/R2 写签名或原始私有 URL。统计相同路径但查询参数不一致只作线索，不直接算同一版本。
2. 原始 XML 始终保留原字节及 SHA256。对于播放用 SRT/VTT，从该原始文件重新计算：`输出毫秒 = XML 毫秒 + (title_time - cut_start) × 1000`。完整视频 `cut_start=0`；准确裁掉整段片头时输出等于原始 XML；其它裁剪用已核实的实际裁剪值。只在最后输出四舍五入。播放器 Skip 是寻址，不是裁剪。片尾与正文时长不是偏移参数，不拉伸、不做逐字高亮。
3. 每次核对实际被客户端消费的字幕路径、版本指纹和已对齐记录；不得向已经偏移的成品字幕重复加偏移；历史批次始终从原始 XML 重建，重建稿与线上摘要相同则只验收，不重复写入。若客户端直接消费原 XML 并另有片头换算，不再给它套已偏移文件。不同线路、来源相同但裁剪或查询条件不明，以及人工重排过的时间轴，分别验收，不覆盖。
4. 非视频首发可保存正文零点的字幕供读课，清楚区分与完整视频的播放轴，不阻塞 Read、Word、Storybook 或 Quiz。视频后补前先核准播放版字幕，实测开头、中段、结尾各一处，记录片头、裁剪、偏移、原 XML 摘要、输出摘要、播放资产指纹和三处读回验收。不以相同视频路径或数值预检代替三点实播；未验收不宣称已对齐。没有字幕的合规歌曲不凭空生成时间轴。
5. 预检工具：`node automation/littlefox-daily/subtitle-timeline.mjs <私有请求文件>`；测试：`node automation/littlefox-daily/subtitle-timeline.test.mjs`。输入字段见工具注释。工具仅从原始 XML 生成本地 VTT 候选与脱敏回执，不写 GitHub 或 R2；正式修改须由现有授权 GitHub Actions 路径执行、备份后读回，不能把视频后补的仅视频写入当成字幕发布。如缺合规字幕单项发布方式，先保留候选与验收记录，不用全课强制重发替代。
源代码参考：[官方字幕时间换算](https://res.littlefox.com/static/player_h5/js/VideoSubtitlePlayer.js)、[官方 Skip 与播放参数](https://res.littlefox.com/static/player_h5/js/player_h5.js)。

**历史重新处理与替换。** 用户确认所有已有 Little Fox 播放字幕（含人工对轴版本）都从同集官方原始 XML 重新计算，不沿用旧偏移，也不因曾人工处理而从队列排除。《三国演义》第16集试发已由用户确认正确（2026-12-14）。后续扩展到所有 Little Fox 已有播放字幕，由 Dot 逐集核对版本、片头和视频裁剪，实播质检后直接分批替换，不再等用户逐集验收。缺原始素材、无可用播放源或视频版本尚未核对的单独登记，其他剧集继续推进。发布只替换站内使用的 VTT，原 XML 不动，旧 VTT 按哈希备份，其它课程资源与学习记录不动。审核清单位于 `automation/littlefox-daily/subtitle-supplements/Cxxxxxxx.json`，沿用同一 Little Fox Reviewed Outbox Actions 的 `subtitle_timeline` 模式；手动触发默认 dry-run，只有新增且明确审核通过的清单才自动正式发布。发布器校验三个实播点、现行视频指纹、原始 XML/线上旧稿/候选 VTT 三个哈希、条件写入及读回。已手动调过旧版延迟的个人设备，试播时把字幕延迟重置为 `0.0s`，以免个人补偿和新版字幕重复叠加。

**字幕文本及中文轨。** 播放用 VTT 去除官方格式残码 `[n@`、`[n3@`、`[i@…@i]` 等，保留正文、标点与有效字幕提示，官方原始 XML 不改动。历史替换清单使用 `captionTextPolicy: "lf_markers_v1"`。中文字幕以完成校准的英文字幕分句和毫秒时间为唯一主轴，先核对同集对照译文与英文原稿，按英文每条拆分或合并中文、复核人物和上下文；不按译文行号硬套、不用中文反改英文。原英文轨独立保留；网站双语沿用已有 `subtitleTracks.englishChinese` 约定，轨道读回与客户端验收后才标记上线。

双语补充沿用 `littlefox-outbox-publish.yml`。`automation/littlefox-daily/bilingual-supplements/Cxxxxxxx.json` 只登记同集译文切分位置与已审核的原英轨、官方双语段落、中文轨和双语轨摘要，不提交整段原始素材。Actions 在重新校验逐段英文和时间轴后，先以版本路径写读 `zh.vtt` 与 `en-zh.vtt`；备份原课程索引，条件更新该集 `subtitleTracks`，其余字段和默认英文轨不变。网站和 R2 读回一致后认定上线，不另向用户发字幕附件。仅英文历史批次可将 2–16 个已审核的新增 `subtitle-supplements` 清单放同一提交，逐集出具官方证据和读回状态；混合操作都拒绝。

### 11.1 已有 Little Fox 英文字幕直接替换（2026-12-14 更新）
业主确认：无需把视频版本比对或逐集实播抽查作为上线前置条件。普通课程默认 VTT 按同集官方原 XML 与 `contents_info` 片头时长直接重算；不访问视频或试播资源、不在原 VTT 上二次叠加偏移。用 `timingPolicy: "official_episode_offset_v1"`、`authorizationPolicy: "owner_approved_official_offset_20261214"` 和逐集 `officialTiming`（同 C-ID 的 title_time/play_time/play_subtime）登记。默认完整播放轴使用 `cut_start: "0"`；已有明确裁剪记录不改成完整轴，沿用其对应偏移。旧审核清单保持原校验，不强制重发。视频哈希仅固定当前站内播放配置、阻止并发改写，不需要与官方视频指纹相同。保留集号/原 XML/旧稿/候选哈希、残码清理、条件写、备份和 R2 读回；不改课程、视频、原始字幕或其它资源。已有双语轨不得只动英文导致脱轴；两轨须配套重算，经同一时间轴核验。缺官方字幕/片头参数或不是默认 VTT 路径的单列。发布回执不得称作“实播通过”。

**《三国演义》补齐（12月14日业主追加）。** 第1–6集在网页 Watch 实际走现有 HLS 优先分支，旧索引的 `video.source` 仍写 B站；第7–8集已登记 HLS 和默认字幕路径但保持 Watch 关闭。审核清单仅该系列第1–8集、准确 C-ID 可用 `routePolicy: "three_kingdoms_public_hls_v1"` 更新默认字幕，执行一次同集官方片头偏移，不编辑视频地址、替换播放源或开启 Watch。与现行普通路线一样核对字幕对象、保存旧稿并读回。第11集已确认同集官方对照版有三处同指汉献帝的称谓差异，中文把署名和敬语合了一段。专用 `translationProfile: "three_kingdoms_11_named_emperor_signature_v1"` 只用于 C0013407；先严校全部英文段落及中文结构，把中文署名和敬语按原英轨分两条，不改英文、正文或时间轴。其他系列继续用通用严校。
所有 Little Fox 系列均可在单独 Git 提交中批量登记同一系列的 2–8 份全新审核双语清单；C-ID 和集数均不得重复。先对整批只读预检，再串行逐集发布、版本化存储、条件更新和读回；遇到不匹配停止并保留已完成回执。仍逐集核对正式资源、播放路由、官方译文和哈希；既有系列专用例外不扩展，单集纠错仍单独发布。代码、非字幕、混合类型和已存在清单不得混入批量提交。因旧系列限制而零写入拒绝的既有批次，可单独增加 `bilingual-batch-retries/<失败Actions运行ID>.json`，只含 `schemaVersion:1` 与 `originalCommit`，由 Actions 核对原失败回执、原始提交及未变更清单后重试，不重提清单。
