# 趣配音云端版

本模块接入 `yqxyy-r2`；浏览器入口为 `#/dubbing`，管理员入口为 `#/dubbing/admin`。不需要用户电脑安装 Python 或 FFmpeg。

## 数据流与权限

1. 管理员登录后选择原声 MP4 和消音 MP4，核对批量配对，通过现有 Supabase `pone-upload?kind=dubbing` 流式上传 Pone。也可以在 pone.rs 上传后粘贴返回的两条 `https://u.pone.rs/...mp4` 直链。
2. Netlify 接口每次向现有 Supabase Auth 查询当前用户，只接受服务器返回的 `app_metadata.site_admin=true`。浏览器标记不授予服务器写权限。
3. 私有任务放在 R2 `_dubbing/jobs/<id>.json`，识别检查点放在 `_dubbing/chunks/<id>/`，待处理标记为 `_dubbing/queue/<id>.json`。这些路径不在 `/data/*` 公开代理范围内。
4. GitHub Actions 在临时目录下载两份视频，FFmpeg 检查时长及 10% / 50% / 90% 画面抽样，仅从原声提取第一条音轨，转换成 16 kHz 单声道 WAV。每段约 5 分钟、边界重叠 1 秒，用词中点去除重复，再按标点、停顿、时长和词数切句。
5. 只有提取的音频发给 Groq `whisper-large-v3`，请求英文、词级和句段时间戳。消音视频不发送给 Groq。运行结束自动删除临时视频，不修改 Pone 文件。
6. 完成的材料需要人工校对并发布。发布快照为 `data/dubbing/materials/<id>.json`；保存草稿不改变已发布版本。条件写入和版本号避免多窗口覆盖，执行令牌避免旧任务覆盖新任务。
7. 学习者逐句听原声、对着消音画面录音、回放和整段预览。录音留在本浏览器 IndexedDB，按账号、材料和字幕版本隔离。不会自动上传录音，不增加积分或生成发音评分。

## 配置（部署前）

GitHub 仓库 Actions Secrets：

| 名称 | 用途 |
| --- | --- |
| `GROQ_API_KEY` | 用户已添加；只供云端识别使用 |
| `R2_ENDPOINT` / `R2_BUCKET` | 现有 R2 地址和桶 |
| `DUBBING_R2_ACCESS_KEY_ID` / `DUBBING_R2_SECRET_ACCESS_KEY` | 可选的专用读写凭据；不配置时复用现有 `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`，但原凭据必须有读写权限 |

Netlify 的 Functions 环境变量：

| 名称 | 用途 |
| --- | --- |
| `R2_ENDPOINT` / `R2_BUCKET` | 现有配置 |
| `DUBBING_R2_ACCESS_KEY_ID` / `DUBBING_R2_SECRET_ACCESS_KEY` | 可选；未配置时复用现有 R2 凭据。需有对象读写、目录列举权限 |
| `DUBBING_GITHUB_TOKEN` | GitHub fine-grained PAT，仅允许此仓库，Repository permissions → Actions: Read and write；可选，用于即时启动；不配置时默认由每 5 分钟的云端取件任务领取 |
| `DUBBING_WORKFLOW_REF` | 可选，默认 `main`；工作流首次启用需先合并到默认分支 |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` | 可选；默认沿用当前网站的公共项目连接参数，不是 service_role |

Groq Key 不填在网页、Netlify 或代码里。所有凭据只在相应平台的秘密配置中保存。修改 Netlify 变量后重新部署。

需要部署更新后的 Supabase `pone-upload` 函数，新增 `kind=dubbing` 管理员限制，并允许当前 `yqxxyy.netlify.app` 来源。使用 Supabase 项目现有部署方式发布 `supabase/functions/pone-upload/`。未部署时可先在 pone.rs 上传并使用视频直链。

本次不需要新增数据库表。默认每 5 分钟扫描 R2 私有待处理队列，空队列不安装 FFmpeg；每次最多处理 3 份材料。可在 Actions 手工运行 Process dubbing material，留空参数时领取队列。合并到默认分支后定时任务才会启动。注意：检查到当前 `.github/workflows/deploy.yml` 并不会对任意代码提交自动发布；合并后应手动运行现有 Deploy 工作流，目标继续使用现有 `yqxxyy` 站点，不新建或迁移网站。

## 操作

- 上传前准备同一剪辑、同一速度的两个 MP4。建议短片段，H.264 / AAC，最长 30 分钟，单文件不超过 1 GiB。
- 选择多个文件后逐行核对原声与消音配对；单个视频上传完的直链会暂存本浏览器，另一文件失败后可以重选同一批文件重试，已经成功的文件不重复上传。Pone 没有在本工具中实现字节级续传。
- 云端检查有提示时暂停，管理员对照预览后确认继续。抽样通过也不能证明逐帧一致；不同剪辑、变速需要更细校对。
- 识别失败点击重试，已成功分段从 R2 恢复。网络、429、部分 5xx 每段最多请求 4 次，遵守不超过 60 秒的 Retry-After，超过则保存失败等待人工稍后重试。进度为阶段和已完成分段比例，不是预计剩余时间。
- GitHub 排队、取消或强制超时可能没有最终状态；记录超过 1 小时后允许重试，旧执行令牌不能覆盖新记录。
- 校对可改文字和时间、全文替换专有名词、整体偏移、新增删除和手工切分。没有准确切分时间时会提示按文字长度估算。
- 先保存再发布。可以下载 SRT / VTT / JSON，或下载含这三份字幕及视频直链、原视频校验值的 ZIP。视频继续留在 Pone，不在 ZIP 中复制。
- 录音需要 HTTPS 和麦克风权限，建议戴耳机。每句可重录覆盖；刷新可恢复当前账号同一版本录音。清除浏览器存储会丢失录音，版本更新后保留旧版本数据但不把旧录音套到新字幕。
- WAV 导出是按视频时间轴排列的配音音轨（未录句留白），不含背景音乐或视频。可整段在线播放配音与消音视频的背景音；尚不支持 MP4 合成、录音云同步、分享作品或评分。暂停、拖动后重新点击整段预览。

## 实际限制与来源

- [Pone 首页](https://pone.rs/)标注每文件 1 GiB；[上传 API](https://pone.rs/api)是 `files[]` multipart。现有中转请求约 130 秒、浏览器等待 140 秒，慢网和大文件仍可能超时，此时可去 Pone 上传后粘贴直链。Pone 是第三方公开文件托管，不提供本工具可控制的私密权限或删除 API。请按其 [FAQ](https://pone.rs/faq) 使用有发布权的素材；其规则还限制上传完整动漫/电视剧集（FAQ 有特定例外）。
- [Groq 官方说明](https://console.groq.com/docs/speech-to-text)列出上传大小、模型、时间戳、最低计费长度等限制。工具每次音频上传小于 24 MB，不依赖更高套餐上限。免费额度、每分钟请求/音频额度按账户控制台为准；批量功能不等于无限免费。每段可能重试产生额外调用；服务在响应后进程中断的极小窗口中也可能重复计费。
- [GitHub 定时任务规则](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)允许最短每 5 分钟运行，但高峰会延迟；公开仓库连续 60 天无活动时可能自动停用，需要在 Actions 重新启用。GitHub-hosted runner 的排队、运行分钟数和账户额度也影响任务，不承诺即时完成。大视频下载两次加分段请求可能超过 55 分钟工作流限制。每次重试会重新下载源视频进行校验，但复用识别结果。
- 字幕是识别初稿，背景音、角色重叠、片名人名、语速及分段边界可能识别错误；专有名词提示不保证采用。没有说话人识别、角色分配、强制对齐或机器评分。

## 验证

```sh
npm ci
npm test
node --test tests/dubbing.test.mjs
python -m unittest discover -s tests -p test_dubbing_worker.py -v
npm run build
node --check js/app.js
git diff --check
```

Python 测试需要系统 FFmpeg，或通过 `FFMPEG_EXE` 指定。GitHub worker 使用 Python 3.12、FFmpeg、`boto3==1.42.5`。测试只使用生成的短视频和模拟识别，不消耗 Groq 额度。

浏览器测试 `node tests/dubbing.browser.mjs` 需要 Playwright 和 Edge（Windows）/ Chromium（Linux），以及系统 FFmpeg（或 `FFMPEG_EXE`）；测试自动生成 `.netlify/dubbing-browser/fixture.mp4` 两秒 H.264/AAC 测试片。它使用模拟麦克风，验证发布快照隔离、录音保存恢复、同步回放和 WAV 导出；没有真人麦克风试听、线上真实 Groq 或 Pone 大文件上传验证。
