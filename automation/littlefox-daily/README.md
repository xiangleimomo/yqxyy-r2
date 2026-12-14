# Little Fox incremental worker

> **当前执行入口（V1.8.21 恢复阶段）：** [Dot 工作流统一规范 V2.0](../../docs/DOT_WORKFLOW_V2.md)。涉及任务登记、数据源、发布、恢复状态，以新规范和当前启用的 GitHub Actions 为准；历史内容仅供追溯，不恢复旧流程。

**当前启用的是 `littlefox-collect-handoff.yml` + GPT 审核 + `littlefox-outbox-publish.yml`。下面 `run.mjs` / `littlefox-daily-r2.yml` 的 AI 生成器属于历史暂停方案，不再执行；当前采集算法以启用代码和实际源验证为准。**

**Only scheduled GitHub Actions -> official current episodes -> verified lessons -> R2.** No Netlify build, Supabase queries, video rehosting, old 720p scanning, or repository data commits.

Entrypoint: `node automation/littlefox-daily/run.mjs`.
Tests: `node --test automation/littlefox-daily/*.test.mjs`.
The schedule and secrets are declared in `.github/workflows/littlefox-daily-r2.yml`.
Full runbook: `docs/LITTLEFOX_GITHUB_ACTIONS_R2.md`.

Manual dispatch defaults to dry-run. Scheduled dispatch can publish only after resource verification, bilingual paragraph alignment, evidence-bound quizzes, an independent model review, R2 readback, and public site verification. Secrets are never written to source control.

Pone is an optional large-file adapter (`pone.mjs`), not the destination for JSON/HTML/VTT/XML; HLS streaming source links are referenced rather than mirrored. It is disabled unless approved and configured.

> **AI credentials:** GitHub Models retired on July 30, 2026. For real V2 course generation, configure a separately billed GitHub Actions secret `LF_OPENAI_API_KEY` (or implement and verify another current provider). Without it, the pipeline fails closed and never publishes partial lessons.
## C-ID resolution: sequential R2 continuity (2026-12-04)

- Do not search Bing, the official full-series catalog, or external search engines for a new C-ID.
- For each calendar release, read that series' live R2 `episodes.json`. Set the next absolute site episode number to `max(episodeId) + 1`.
- Derive the candidate C-ID as the latest earlier R2 episode's verified `sourceContentId` (or `storyBook.contentId`) plus the episode-number gap. For the normal daily incremental case, this is the previous C-ID + 1.
- The candidate is provisional, not proof. Verify the official player returns that exact C-ID and its title matches the calendar title; then verify official English Text, timed caption XML and Storybook availability. Only complete source packages are handed to ChatGPT.
- If the R2 index has no valid previous C-ID anchor, or the official title/content does not match, block that episode. Never search, guess, skip ahead, or silently change the sequence.
- Existing episodes are never overwritten. R2 publication remains the only authority for the next episode/C-ID anchor.
- The calendar's chapter number is retained as metadata only; it is not used to calculate the absolute site episode number.

Validation: `node --test automation/littlefox-daily/core.test.mjs` in a normal Node.js checkout. The repository unit tests use mock official responses and do not prove live website/R2 connectivity.

## Official catalog C-ID discovery (2026-11-13)

The scheduled GitHub collector reads the official monthly calendar, then matches the exact episode title in the official full-series catalog `contents_list_v2/FSxxxx`. That catalog entry supplies both the absolute series episode position and its `data-fcid` C-ID. The collector uses this official C-ID directly, then verifies the official player title, M3U8, English Text, Storybook and caption XML before handing off the source artifact. It does not discard the catalog C-ID or depend on third-party search results. If the exact catalog title is missing or ambiguous, the episode remains blocked; no C-ID is guessed. ChatGPT receives only the verified source artifact and handles the teaching materials; GitHub then handles R2 publishing.

## 2026-12-14 工作日增量
以 [V2 第10–10.2节](../../docs/DOT_WORKFLOW_V2.md) 为准。Dot 制作官方 Quiz 和非视频模块，Actions 独立发布；授权视频走 `video-supplements/Cxxxxxxx.json`。旧视频前置和自行出题不再适用于新增课程。
