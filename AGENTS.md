# AGENTS.md

写给参与本仓库的开发者与编程代理（Codex、Cursor、Claude Code、Gemini CLI 等）。动手前先读完这一页；细节以链接文档和代码为准。

## 1. 这个项目是什么

拾讯是**个人 Agent 资讯的下游归档、可视化与阅读平台**。

越来越多人让个人 Agent（Grok 定时任务、GPT 自动化任务、自建 Bot、本地定时脚本等）去巡检 X、GitHub、论文和安全社区，筛出资讯写成 Markdown 简报。Agent 擅长「筛」和「写」，但聊天窗口、消息流和网盘文件夹不适合「读」和「留」。拾讯接住这些简报：原样归档，拆成可检索的卡片，用专著式排版阅读，并保留版本历史。

另有一条**一手信源速递**：Workers Cron 每 5 分钟直连 138 个公开频道（社区、GitHub、论文、技术博客、37 个安全研究博客、KEV / NVD / GHSA / OSV）。它与 Agent 简报互相对照，也能通过 `/api/feed/export` 和 `/feed.xml` 反过来喂给上游 Agent。

```text
个人 Agent 筛选 ──Markdown──▶ 拾讯：归档 · 解析 · 搜索 ──▶ 卡片画廊 / 专著阅读器
                               ▲
                138 个公开频道 ─┘（零模型直连，作为一手事实对照）
```

## 2. 现状与方向

| 维度 | 现状（代码已实现） | 方向（尚未实现，不要假设已存在） |
| --- | --- | --- |
| 上游来源 | 解析规则按 Grok 日报格式制定（[REPORT_FORMAT.md](REPORT_FORMAT.md)）；`source` 只记录 `Google Drive 导入` / `手动导入` | 兼容更多 Agent 的 Markdown 习惯；记录并展示产出简报的 Agent |
| 投递通道 | Google Drive + Apps Script（`/api/sync`）；`POST /api/reports` + `INGEST_TOKEN`；所有者页面导入 | 现成的 Webhook / CLI 投递模板 |
| 专题 | `topic` 只有 `全球技术社区`、`安全专题` | 可扩展专题 |

做「方向」里的功能时，要同时改契约（`#shared` 类型、[openapi.yaml](openapi.yaml)）、迁移和测试，不要只改界面文案。

## 3. 不可妥协的原则

1. **上游负责智能，下游保持确定性。** 服务端与前端不调用任何模型，不改写、不润色上游原文。导入经 SHA-256 去重，旧版转存历史，写入后全文回读比对。
2. **不伪造数据。** CVSS、热度、星级、跨源共振等标记只能来自原文或信源里的真实字段；没有数据就不渲染。禁止用哈希或启发式编造数值。
3. **公开阅读，写入鉴权。** 读取、搜索、下载、导出、RSS 都免登录。导入、删除、恢复版本、手动抓取只认 Cloudflare Access JWT 加 `OWNER_EMAILS`（同源），或服务端令牌。前端隐藏按钮只是降噪，每个写接口必须自己校验。
4. **外部输入一律不可信。** 链接只放行 http(s)（`safeHref`），HTML 剥离或转义，抓取失败只记录状态码类信息。

## 4. 视觉基调

- 不要「AI 仪表盘」审美：霓虹渐变、发光描边、毛玻璃套盒、满屏 Sparkles 图标、卡片套卡片。
- 浏览页（发现信号、信息源）：实体标本画廊质感，样式原语在 [surfaces.css](packages/web/src/styles/surfaces.css)。卡片按条目真实类型区分（通告、仓库、论文、发布、讨论）。
- 阅读页：无盒的瑞士网格长卷，样式在 [markdown.css](packages/web/src/styles/markdown.css)，版式编排在 [markdown-briefing.ts](packages/web/src/lib/markdown-briefing.ts)。
- 数字、序号、代码、元数据使用 `JetBrains Mono Variable` 等宽字体（`tabular-nums`）。

## 5. 架构边界

```text
packages/shared (#shared) ◀── packages/api (#api)
        ▲
        └──────────────────── packages/web (#web)
```

- `shared`：类型、常量、`apiPaths`、日报解析与导入校验，无运行时依赖。改了日报派生解析，**必须把 `DIGEST_VERSION` 加一**。
- `api`：Fetch 处理器，分层 `routes → services → repositories`，另有 `feeds/`。不得引用 `#web`、React、Next、`cloudflare:workers`。`now`、`DB`、`feedFetch` 都由参数注入。
- `web`：只通过 `src/api/client.ts` 访问后端。不得引用 `#api`、Next、`cloudflare:workers`、`drizzle-orm`。
- `app/`：宿主接线层。`components/ui/`：vendored shadcn，业务组件放 `packages/web/src/components/`。

越界 import 会被 `eslint.config.mjs` 拦下。详见 [ARCHITECTURE.md](ARCHITECTURE.md)；新增接口步骤见其末节。

## 6. 上游接入

- **API 直连**：需先设置 `INGEST_TOKEN`（见 [DEPLOY.md](DEPLOY.md)「程序直连投递」）。`POST /api/reports`，带 `Authorization: Bearer <INGEST_TOKEN>`，不带浏览器 `Origin`；请求体 `{ date, topic?, raw }`，正文至少 100 字、不超过 500 KB。
- **Drive 中转**：Agent 把 `YYYY-MM-DD_全球技术社区.md` 写进指定目录，Apps Script 每 15 分钟增量投递并回读核对（[integrations/google-apps-script](integrations/google-apps-script/README.md)）。
- 格式：首个 `# ` 标题含与文件名一致的日期，动态写在 `①` 章节里才会拆成卡片（[REPORT_FORMAT.md](REPORT_FORMAT.md)）。

## 7. 代码纪律

- 单文件硬上限 1,000 行；超过 500 行时考虑按职责拆分。当前超过 500 行的有 `App.tsx`、`lib/markdown.ts`、`feed/SignalCard.tsx`、`styles/markdown.css`，改动它们时顺手拆分，不要继续加长。
- 先用纯函数把输入转成判别联合类型，组件只做声明式渲染；不要在 JSX 里写多层前瞻循环。
- 能派生的状态不要另存（例如预览抽屉的开关直接由 `selectedId` 派生）。localStorage 偏好统一走 `useLocalStore`。
- 相互独立的读取、哈希和外部请求用 `Promise.all` 并行；D1 写入保持串行。

## 8. 命令与交付检查

```sh
npm run dev -- --hostname 127.0.0.1   # http://127.0.0.1:5173
npm run check                         # tsc + eslint + 全部测试（必过）
npm run build:cloudflare              # 生产构建；之后执行 git checkout -- tsconfig.tsbuildinfo
npm run db:generate                   # 改 schema.ts 后生成迁移
```

提交前：

- [ ] `npm run check` 全绿；新解析逻辑或接口补了 `tests/` 并更新 `openapi.yaml`。
- [ ] `npm run build:cloudflare` 通过，`tsconfig.tsbuildinfo` 已还原。
- [ ] 改了 UI 或 Markdown 渲染：在浏览器里看过发现信号、信息源、阅读器的浅色与深色主题。
