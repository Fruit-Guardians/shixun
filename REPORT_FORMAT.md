# 日报格式与上游 Agent 联动规范

拾讯坚持「上游负责智能，下游保持确定性」：**数据库始终一字不改地保存原始 Markdown**，并在导入与读取时通过确定性规则派生出首页卡片、领域标签、目录与瑞士专著阅读版式。

- **核心解析规则**：[`packages/shared/src/parser.ts`](packages/shared/src/parser.ts)
- **专著版式 AST 编排**：[`packages/web/src/lib/markdown.ts`](packages/web/src/lib/markdown.ts)、[`packages/web/src/lib/markdown-briefing.ts`](packages/web/src/lib/markdown-briefing.ts)
- **Drive 同步器**：[`integrations/google-apps-script/Code.gs`](integrations/google-apps-script/Code.gs)
- **标准联动提示词常量**：[`packages/web/src/lib/agent-prompt.ts`](packages/web/src/lib/agent-prompt.ts)（也可在站点右上角「同步」弹窗中一键复制）

---

## 1. 文件交付与版本归并约定

```text
2026-10-17_全球技术社区.md
2026-10-17_安全专题.md
```

- **格式与编码**：必须是 UTF-8 纯文本 Markdown 文件（`.md`、`.markdown` 或 `.md.txt`），**严禁**保存为在线 Google Docs 文档（`application/vnd.google-apps.document`）。
- **大小与长度**：正文不少于 100 字符、不超过 500 KB。
- **日期强一致**：文件名里的 `YYYY-MM-DD` 必须与正文第一个 `# ` 标题里的 `YYYY-MM-DD` 完全一致（填报道覆盖的那一天，例如固定 UTC-8 的「昨天」），否则同步失败并在同步面板列出原因。
- **专题映射**：文件名含 `安全专题` 归入 `安全专题`，其余归入 `全球技术社区`。
- **同日同专题自动版本归并**：同一 `(date, topic)` 无论通过新的 Google Drive `fileId` 重传、API 直连（`POST /api/reports`）还是页面手动导入，只要正文 SHA-256 发生变化，都会自动归并为该期的 `revision + 1`，旧版完整转存至 `report_versions` 供在线 Diff 校样对比，绝不产生重复刊期。
- **零卡片非阻断体检**：若正文合法但未从第 `①` 章拆出动态卡片，原文照常归档，接口返回 `warnings` 并在导入提示或 Apps Script 日志中明确告警。

---

## 2. Markdown 语法 ↔ 平台 AST 节点 ↔ 渲染组件 1:1 对照表

| 上游 Markdown 语法 | 解析出的 AST / 数据节点 | 平台触发的渲染组件与交互 |
| --- | --- | --- |
| 首行 `# YYYY-MM-DD 全球技术社区日报`（无 YAML 头） | `Report.date` + `h1`（阅读器 `hideLeadingH1` 去重） | 同步器日期核验 + 首页 `Hero` 封面刊头 + 阅读页主标题 |
| 开篇 `（固定 UTC-8 时间窗口…）`（圆括号包裹） | `{ type: 'p', tone: 'aside' }` | 阅读页开篇低对比度编辑按语 `.tone-aside` |
| `## ① 章节名（括号副注）` ～ `## ⑥ 章节名` | `Section` + `{ type: 'h2' }` → `parseChapterHeading` | 悬挂章节头 `.md-chapter`（左侧 `01`–`06` 等宽序号 + 灰色副注 `.md-chapter-note`）+ 书脊目录 |
| 第 `①` 章内 `1. **标题**`（前 3 条放全篇必看） | `Story`（`index 0..N`）+ `{ type: 'story', id: 'story-N' }` | `#01` 自动升格为首页**跨双栏 `HEADLINE` 主卡**；前 3 条进入封面导读；阅读页生成左侧悬挂序号、领域聚焦与单条收藏 |
| 3 空格缩进 `**作者**：姓名 @handle` | `StorySections.bylines` + `{ kind: 'mention' }` | 阅读页署名栏 `.md-story-byline` + 卡片 `authorHandle` + `@handle` 胶囊链接 |
| 3 空格缩进 `**发生了什么**：…` | `Story.summary` + `StorySections.narratives` + `tagsFor` | **首页卡片摘要** + 7 大领域自动分类 + 卡片底栏技术特征词 / `CVE` 铭牌 / `KEV` 标记 + 阅读页主叙事 |
| 3 空格缩进 `**验证与局限**：…` | `StorySections.otherFields`（`fields` 节点） | 阅读页正文下方的结构化证据边界键值行 `.md-fields` |
| 3 空格缩进 `**为什么值得关注**：…` | `StorySections.insights` | 阅读页墨线侧边批注块 `.md-story-marginalia`（自动带 `关注点 — ` 前导词） |
| 3 空格缩进 `**原始帖**` / `**相关链接**`（裸 URL）+ `**热度**` | `StorySections.footers` + `CitationUrlLink` + `inferHeatLevel` | 底部引文栏（裸 URL 自动渲染为 `𝕏 @user` / `GH owner/repo` / `arXiv` 徽标 + **138 频道跨源悬停印证**）+ **左侧 3 格热度仪 `.md-heat-meter`** |
| 第 `②/⑤` 章：`### 领域` + `- @handle（身份）：…值得长期关注` | `{ type: 'h4' }` + `VoiceBulletItem`（`.md-list-voices`） | 对齐主轴的等宽分组小标 + **首字母活字墨印 `.md-voice-monogram`** + 行尾 **`长期关注` 角戳 `.md-voice-stamp`** |
| 第 `③/④` 章：`1. **名称**` + 缩进字段 + `**推荐**：高/中高/中（理由）` | `<ol class="md-list-entries">` + `thesis` 字段 + `extractProjectRating` | **左侧 `01` 悬挂编号** + 核心论点高光 + 右上角 **`★★★ 重点推荐` / `★★☆ 值得跟进` / `★☆☆ 持续观察`** 星级印记 |
| `## 只有 10 分钟，最值得看的 X 原帖` + `1. **标题**…` + 末段 `以上内容基于…` | `TearSheetBlock` + `.md-list-tearsheet` + `TRAILING_ATTRIBUTION` | 阅读页顶部 **`10m 速览 ↓` 跳转按钮** + 文末**四角十字准星速览笺 `.md-tearsheet`** + 框外独立卷尾落款 |

---

## 3. 解析器内置的抗漂移容错（Postel 法则）

大模型在长文本后半程偶发出现微小的 Markdown 漂移时，派生解析器在不改动 `raw` 原文的前提下自动兼容以下写法：

- **冒号位置漂移**：`**作者**：…` 与 `**作者：** …`（冒号包在 `**` 内外均可识别字段标签）。
- **列表符前缀漂移**：第 `①` 章字段前误加 `- **发生了什么**：…` 时自动剥离前导 `- ` / `* ` 提取干净摘要。
- **编号符号漂移**：条目标题支持 `1. **标题**`、`1、**标题**`、`1) **标题**` 及 `### 01. 标题`。
- **缩进遗漏吸附**：第 `③/④` 章有序条目下方若漏写 3 空格缩进（顶格写 `**GitHub**：…` / `**核心功能**：…` / `**推荐**：…`），已知结构化字段仍会自动吸附进当前条目，星级印记与编号不会断裂。
- **速览笺序号兼容**：`## 只有 10 分钟…`、`## ⑥ 只有 10 分钟…`、`## ⑦ 只有 10 分钟…` 均可正常触发 `10m` 十字准星速览笺。

> [!WARNING]
> 以下写法仍会导致无法拆出卡片（原文照常归档并触发 `warnings`）：
> - 第 `①` 章条目标题写成无序列表 `- **标题**`，或编号后未加粗 `1. 标题`；
> - 在第 `①` 章内部插入整行加粗的领域名（如 `**AI 领域**`，会被当作一条空动态；分组请只放在第 `②` 章并用 `### AI`）；
> - 开头添加 `---` YAML front matter。

修改 `#shared` 派生解析规则时，必须将 [`DIGEST_VERSION`](packages/shared/src/parser.ts) 加一（当前为 `3`），线上已有日报会在读取时自动按新规则无损重算，详见 [ARCHITECTURE.md](ARCHITECTURE.md)。

---

## 4. 标准上游 Agent 提示词骨架

完整可直接复制的定时任务提示词见 [`packages/web/src/lib/agent-prompt.ts`](packages/web/src/lib/agent-prompt.ts)（或在站点「投递通道与同步状态」弹窗点击「复制标准 Agent 提示词」）。核心正文骨架如下：

```markdown
# 2026-10-17 全球技术社区日报

（固定 UTC-8 时间窗口：2026-10-17 00:00–24:00；实际检索时间：2026-10-18 09:00 UTC+8；互动量均为检索时可见快照。）

## ① 昨日重要动态（按技术价值排序，前 3 条为全篇必看）

1. **Claude 破解 NIST ECDSA 曲线种子 25 年谜团**
   **作者**：Steve Weis（Anthropic）@sweis
   **发生了什么**：通过位滑动扫描 + LLL 格约简证明 NIST P-256 种子来自 1990s C 库 `lrand48` PRNG，以 1997–98 年 Unix 时间戳初始化。
   **验证与局限**：独立可复现；属于生成历史澄清而非密码学破解。
   **为什么值得关注**：直接消解长期后门疑虑，展示前沿模型在可验证密码学考古上的工程能力。
   **原始帖**：https://x.com/sweis/status/2111165738836717980
   **相关链接**：https://www.anthropic.com/research/ecdsa-curve-origins
   **热度**：极高，约 7.5k likes / 3.4M views

## ② 核心博主追踪（按领域分组）

### AI
- @sweis（Steve Weis / AI 与密码学）：发布 NIST 曲线种子溯源复现 https://x.com/sweis/status/2111165738836717980 。持续关注理由：一手可复现安全研究（值得长期关注）

## ③ 热门技术讨论

1. **云沙箱能否真正隔离越权 Agent**
   **核心问题**：容器与内核边界能否挡住自动化漏洞利用？
   **参与**：@rauchg、@PaulosYibelo
   **主要观点**：内核攻击面仍大，microVM 必要但配置边界易出错。
   **代表帖**：https://x.com/rauchg/status/2110514201559228606
   **分析**：Agent 执行环境隔离将长期是云基础设施核心攻防点。

## ④ 开源项目

1. **togethercomputer/HybridAgent — 潜空间与文本混合推理框架**
   **GitHub**：https://github.com/togethercomputer/HybridAgent
   **核心功能**：动态切换 latent 与 text 推理，Apache 2.0 开源代码与流水线。
   **昨日信号**：论文与代码同步开源 https://x.com/omarsar0/status/2110488828062675096
   **新意**：保留工具可观测性的同时大幅降低推理 token 成本。
   **推荐**：高（直接可用流水线，值得 Agent 开发者实测）。

## ⑤ 本期发现的优质博主

- @Jiaru_Zou（Agent 推理架构）：HybridAgent 一作，清晰拆解混合推理动机 https://x.com/Jiaru_Zou/status/2110488828062675096

## ⑥ 检索覆盖与待核验线索
- **各领域收录统计**：AI 6 条、网安 3 条、Web 安全 2 条、二进制安全 2 条、开源社区 2 条、软件工程 2 条、互联网资讯 1 条；补搜后无明显缺口。
- **旧内容再讨论**：无
- **待核验线索**：无

## 只有 10 分钟，最值得看的 X 原帖
1. **NIST 曲线种子溯源**（@sweis）— 25 年密码学悬案水落石出，附完整可复现代码：https://x.com/sweis/status/2111165738836717980

以上内容基于 2026-10-17（固定 UTC-8）00:00–24:00 时间窗口的原帖检索整理；部分论文为预印本，漏洞影响与修复请以官方公告为准。
```
