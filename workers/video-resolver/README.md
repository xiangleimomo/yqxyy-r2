# 独立视频授权解析服务

本服务位于现有 `xiangleimomo/yqxyy-r2` 仓库，复用 Supabase
`aswyecjfjayvrlijmwzl`，不创建新数据库、不替换 Netlify、不代理视频流。
当前为第一阶段：授权 API 适配框架、现有配置读取、跨端协议、网页可选接入。
未确认授权的供应商不会被启用；没有把 iframe 解密或抓包提取当作授权 API。

## 2026-12-05 核实结果

- 已通过只读 Supabase 查询确认：`movie_source_providers` 目前无管理员自定义行。
  `movie_direct_rule` 的 `id=1` 已启用，主机为 `api.obj3.top`。
- 原有 `js/movies.js` 接入 VidFast、VidLink、VidSrc、VidCore、VidRock、2Embed、AutoEmbed
  时生成 iframe URL；电影和电视剧使用各自模板。模板变量为
  `{tmdbId}`、`{seasonNumber}`、`{episodeNumber}`。不改变这些已有线路。
- obj2/obj3 的全站直链规则为 `/hls/movie/{tmdbId}/master.m3u8` 和
  `/hls/tv/{tmdbId}/{seasonNumber}/{episodeNumber}/master.m3u8`。
  能生成 URL 不等于已确认供应商允许原生播放、CORS 或授权转发。
- Little Fox 在既有系列/分集 R2 JSON 中提供 `video.hlsUrl`，不是 TMDB 服务。
  原来的 Watch 和音频阅读路径不变。本版本不把 Little Fox 强行映射为 TMDB。
- Chromium 实际访问 `https://streamjuju.cyou/watch/movie/671` 可正常读取页面；
  页面显示 VIP、111Movies.net、EmbedBandit、VidFast、VidLink 等播放器选项。
  初始加载观测到的 fetch/XHR 以统计/广告请求为主，不能据此断言没有延迟播放接口。
  只读检查其内联脚本发现公开路径字符串 `/api/embed/movie/671`、`/api/sn`、
  `/api/psw`、`/api/ap`、`/api/search` 等；**未验证其响应结构或第三方使用授权**。
  本次未调用令牌生成/解密接口，未提取 iframe 中的受保护媒体地址。
- Fermat/Pythagoras 未出现在本次检查的 StreamJuju 主页面内联脚本中。
  无证据确认这些线路有独立开放 API，也不能确认其 Token、Cookie、IP 或会话绑定规则。
  StreamJuju 与 111Movies 不应当作同一个接口实现。
- 公开 EmbedBandit 文档展示的是 `/embed/movie?tmdb=...` 和
  `/embed/tv?tmdb=...&season=...&episode=...` 的 iframe 使用方法；没有据此确认原生媒体 API。
  参考发现页 https://obj5.top/ ，实际生产域名及授权仍需向供应商确认。
- Cloudflare 已通过账号 API 验证现有 `yqxyy-learning`、`yqxxyy-video-proxy` 两个服务。
  用户确认 Workers 为 **Free** 套餐；账户设置 API 返回 `default_usage_model=standard`，
  这个字段不单独证明免费/付费。订阅 API 因没有账单读取权限返回 403。
  现有 Worker 保持不变，新服务使用不同名称 `yqxxyy-video-resolver`。

## API

`GET /health`：不需要登录，只返回服务标识。

其余接口使用现有 Supabase 用户的 `Authorization: Bearer <access_token>`。
Worker 调用 Supabase `/auth/v1/user` 验证会话，不信任客户端提交的角色或 user_metadata。
访客原有播放不受影响，第一阶段的解析接口需要登录。

```
GET /api/providers
GET /api/resolve?tmdb=671&provider=direct-rule
GET /api/resolve?tmdb=1044&provider=licensed-id&media_type=tv&season=1&episode=1
```

成功格式：

```json
{
  "success": true,
  "type": "hls",
  "url": "https://approved-media.example.com/master.m3u8?...",
  "expires_at": "2026-12-05T12:30:00.000Z",
  "provider": "licensed-id",
  "native_playable": true,
  "headers_required": false,
  "refreshable": true
}
```

`managed-<id>` 读取既有 Supabase 嵌入线路，返回 `type:embed`、
`native_playable:false`、`reason:EMBED_ONLY`，不伪装成 HLS。
`direct-rule` 读取既有规则，无供应商有效期时返回 `expires_at:null`，不编造过期时间。
授权 API 的适配器则必须返回有效 ISO 8601 `expires_at`，拒绝不足 30 秒或已过期的令牌。

错误格式为 `{"success":false,"error":{"code":"..."}}`。
常见状态：401 登录缺失/无效；403 来源或供应商未授权；404 未配置线路；
422 DRM、IP/会话绑定、播放头或媒体 CORS 不受支持；429 限流；502 上游异常；503 服务配置缺失。
不会把上游正文、Cookie、凭据或完整签名 URL 写入错误日志。

## 授权供应商配置

默认 `AUTHORIZED_PROVIDERS={}`，没有任何供应商被默认为已授权。
在获得供应商文档/许可后，通过 `wrangler secret put AUTHORIZED_PROVIDERS` 配置以下结构。
**不要**把带密钥的实际配置写入 Git 或 `js/`。

```json
{
  "licensed-id": {
    "name": "已授权服务商",
    "enabled": true,
    "authorization_confirmed": true,
    "kind": "authorized-json",
    "movie_endpoint": "https://license.example.com/movie/{tmdbId}",
    "tv_endpoint": "https://license.example.com/tv/{tmdbId}/{seasonNumber}/{episodeNumber}",
    "api_hosts": ["license.example.com"],
    "media_hosts": ["media.example.com"],
    "credential_binding": "LICENSE_API_KEY",
    "credential_header": "Authorization",
    "browser_cors_confirmed": true
  }
}
```

再用 `wrangler secret put LICENSE_API_KEY` 保存供应商服务凭据。
支持 `Authorization: Bearer` 或 `X-Api-Key`，不伪造 Origin、Referer、Cookie 或设备身份。
上游 JSON 协议为 `{type:"hls"|"mp4",url,expires_at}`；若供应商有不同的正式协议，
应新增并测试专用适配器，不能直接声称兼容。

`direct-rule` 使用 `kind:"template"`，从数据库读取 URL 模板；同样需要显式设置
`authorization_confirmed:true`、`browser_cors_confirmed:true` 和 `media_hosts`。
数据库新增的嵌入线路通过 `/api/providers` 下次请求读取，动态 API 的权限/凭据必须另行配置。
没有把密钥塞进公开可读的播放源表，也不修改其 RLS。

安全约束：固定 Supabase 项目、固定供应商主机白名单、HTTPS、拒绝 IP/本地主机/端口/用户信息、
不跟随上游重定向、8 秒上游超时、256 KiB JSON 上限、每 IP 与每用户每分钟 30 次限流。
不接受任意 `url` 查询参数，不提供开放代理。DNS 与目标主机由受信任的运维配置管理。
服务响应 `Cache-Control:no-store`，签名地址不会跨用户缓存；默认关闭 Worker 请求日志。

## CORS、代理、DRM 的边界

Worker 只对 `ALLOWED_ORIGINS` 中的网站返回 CORS 许可，原生客户端无 Origin 仍需用户登录。
这只影响解析 JSON。HLS 主清单、子清单、分片、密钥、字幕的 CORS 和授权需要源站正确支持。
第一阶段没有视频代理、清单重写、DRM 许可转发、源站 Cookie 转发或 IP 绑定转换。
不确认浏览器 CORS 的供应商会返回 `MEDIA_CORS_UNCONFIRMED`。
供应商若只许可 iframe，请继续使用原有第三方播放器。
免费 Workers 的限制参考 https://developers.cloudflare.com/workers/platform/limits/ 。

## 网页及 App

`js/video-resolver-config.js` 默认 `endpoint:''`，完全关闭，不改变现有源的默认顺序。
部署/真实授权联调通过后填 Worker 的 HTTPS **origin**，才显示新增“动态授权”播放源。
用户手动选择时解析一次；过期前 30 秒只刷新同一供应商；刷新后恢复播放位置与暂停状态。
离开播放器会取消续期。失败显示状态，不自动跳转其他供应商。
源站可能仍返回提前失效的签名，当前策略是提示手动重选本线路，不无限重试。

PC、手机网页和 Android APK 的 WebView 共用此客户端。APK 固定打包前端，需要新 APK 才能带入改动。
Android TV 可使用相同 HTTPS JSON 契约与 Supabase 会话，但 TV 原生 Java 播放器尚未接线；
必须另做授权登录、到期续期和真机播放测试，不能把 HTTP 协议兼容当作四端播放已验证。

## 本地测试与部署

```sh
cd workers/video-resolver
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
npm run dev
```

本地 `http://localhost:8888` 已在 CORS 白名单。`wrangler dev` 默认 8787，
可临时在浏览器控制台设置 `STORYFOX_VIDEO_RESOLVER.endpoint='http://localhost:8787/'`。
使用自己的测试账号，默认数据库读取为既有公开配置查询，不使用 service_role。

GitHub 工作流 `.github/workflows/video-resolver.yml`：

1. 代码修改自动验证，完全独立于 Netlify。
2. 在 GitHub environment `video-resolver-production` 设置
   secret `CLOUDFLARE_API_TOKEN_VIDEO_RESOLVER`：专用 Cloudflare API Token，仅目标账户 Workers Scripts Edit。
   不把本机 OAuth 令牌上传 GitHub。
3. repository variable `CLOUDFLARE_ACCOUNT_ID=f48db7ed98fa441d54ba9a094cd4d811`。
4. 验证通过后设置 repository variable `VIDEO_RESOLVER_AUTO_DEPLOY=true`，
   此后该目录更新到 main 才自动部署解析 Worker。也支持 Actions 手动运行并勾选 deploy。
5. 供应商密钥保存在 Worker secret，工作流使用 `keep_vars` 保留远端变量。

现有 Netlify 的手动部署规则不变。未配置 GitHub 专用部署 Token 前，自动部署尚未启用。
Wrangler 官方配置参考 https://developers.cloudflare.com/workers/wrangler/configuration/ 。

## 当前验证记录

当前已部署的独立服务：
https://yqxxyy-video-resolver.yqxyy-r2.workers.dev/health 。
已实测健康检查 200、未登录解析 401、非白名单 Origin 403，可信站点返回指定 CORS。
供应商仍默认关闭；这不是已完成第三方真实影片播放的证明。

14 项服务/客户端单元测试、8 项现有 R2 测试通过；
Chrome 验证了 PC/手机动态线路选择、失败不跳源、清理续期任务、
原有直链/iframe/备用线路切换和管理员源编辑。
原有布局测试缺少正式页面已加载的 `web-embed-guard.js`，
用未修改的 HEAD 同样可复现超时；补齐测试夹具后通过。
动态接口的测试使用已知协议的模拟供应商，未声称已取得 StreamJuju 原生播放授权。

VS Code 中可使用“终端 → 运行任务”的“视频解析”系列任务，安装工具、启动本地服务、
测试、检查部署包或手动部署 Worker。不会触发 Netlify。

## 后续供应商验证需要的材料

正式 API 文档/许可、真实测试账户、电影/剧集样例、授权续期和失效规范、
签名是否绑定客户端 IP/会话、允许的播放请求头、各级 HLS CORS、允许原生播放器的平台范围、
是否允许代理以及 DRM 类型。本次不以抓到某个临时直链作为这些条件已满足的证明。
