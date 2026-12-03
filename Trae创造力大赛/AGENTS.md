# AGENTS.md — 证衡｜给一句医学结论做“证据体检”

> **v1.2 · 2026-12-01** · 所有信息以 `docs/` 下正式文档 + `src/styles/open-design.css` 设计系统为准。
> 本文件是给在本仓库工作的 AI 代理（Trae、Claude Code 等）的速查指南。开始任何任务前，请先通读本文，再按需查阅对应的 docs 章节。

---

## 1. 项目一句话

**证衡**是一个面向医学生的医学 RCT 结论审查工具——用户输入一条医学结论，导入 3–6 篇论文，系统抽取 PICO 并由确定性规则引擎裁定 **支持 / 条件支持 / 冲突 / 不可比较 / 证据不足**。

核心原则：**不用另一段 AI 摘要证明这段 AI 结论；"未报告"和"不可比较"必须被明确展示，不得被模型补齐。**

## 2. 参赛上下文

| 项 | 值 |
|---|---|
| 赛事 | TRAE AI 全国大学生创造力大赛 · 学习科研赛道 |
| 身份 | 全国全日制高校在校生 · 个人参赛 |
| 提交截止 | **2026-12-25** |
| 评审权重 | 应用价值 30% · 创新性 30% · 技术实现 20% · 交互体验 20% |
| 硬约束 | 全部代码在 TRAE 中完成，保留 Session ID + 开发截图 |

## 3. 技术栈

### 主选型

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | React 18 + Vite + TypeScript strict | 移动端优先 Web App |
| UI | 原生 CSS + Lucide React | 不引入 Tailwind、Ant Design 等重型组件库 |
| 后端 | Node.js + Hono + `@hono/node-server` | 单进程，不引入数据库 |
| PDF | `pdfjs-dist` | 浏览器端解析文字、页码 |
| 存储 | IndexedDB + `idb` | 工作状态本地持久化 |
| 校验 | Zod | 前后端共享 Schema |
| 模型 | OpenAI 兼容 HTTP 接口 | 通过环境变量兼容 DeepSeek / Qwen / Kimi |
| 测试 | Vitest + Playwright + `@testing-library/react` | 单元 + E2E + 组件 |

### 辅助依赖（docs/04 指定）

| 包 | 角色 | 放在哪 |
|---|---|---|
| `@hono/node-server` | Hono 的 Node.js HTTP 适配器（docs 指定用它启动服务） | 运行 |
| `@testing-library/react` | React 组件测试 | 开发 |
| `tsx` | 开发期直接运行 TypeScript（`tsx watch server/index.ts`） | 开发 |
| `tsup` | 生产构建 server 为 ESM 产物（`tsup server/index.ts --format esm`） | 开发 |
| `eslint` + `prettier` | 代码质量和格式化 | 开发 |
| `concurrently` | 开发时并行启动 Vite + Hono | 开发 |
| `@playwright/test` | 移动端 E2E 验收 | 开发 |

**明确不引入**：Redux / Zustand / Next.js / Tailwind / 数据库 / ORM。

## 4. 目标目录结构

> 当前仓库尚无任何代码。以下是技术设计文档约定的目标结构。

```
src/
  app/              应用壳、顶层状态、路由
  features/
    claim/          结论编辑
    papers/         PDF 导入、论文列表
    matrix/         证据矩阵
    evidence/       原文检查器、字段确认
    report/         Markdown 导出
  services/
    pdf/            PDF 解析和页码片段
    storage/        IndexedDB 持久化
    model/          抽取 API 客户端
shared/
  contracts/        Zod Schema + TS 类型（前后端共享）
  audit/            确定性审查规则（纯函数，无 I/O）
server/
  index.ts          Hono 入口
data/demo/          已核验静态预置案例
tests/
  unit/             规则和 Schema
  integration/      API 和流程
  e2e/              Playwright
docs/               PRD、技术设计、参赛策略（已有）
```

## 5. 核心数据模型

> 以下是精简骨架，完整定义见 `docs/04-technical-design.md` 第 5 节。

### ClaimSpec — 待审查结论

```ts
interface ClaimSpec {
  id: string;
  text: string;                      // "成人手术患者术前音乐干预降低焦虑"
  population: string;                // 人群
  intervention: string;              // 干预
  comparator: string;                 // 对照
  outcome: string;                    // 结局
  timepoint: string;                  // 时点
  effectDirection: "benefit" | "harm" | "no_difference";
  scopeStatus: "draft" | "reviewable";
  createdAt: string;
}
```

### EvidenceField\<T\> — 带原文锚定的证据字段

```ts
interface EvidenceField<T> {
  value: T | null;
  status: "unverified" | "confirmed" | "missing";
  origin: "ai" | "manual" | "demo";
  quotes: Array<{                     // 原文引用锚定
    page: number;
    text: string;
    startOffset?: number;
    endOffset?: number;
  }>;
  note?: string;
}
```

### StudyRecord — 单篇论文的结构化抽取结果

```ts
interface StudyRecord {
  paperId: string;
  title?: string;
  doi?: string;
  design: EvidenceField<"RCT" | "other">;
  sampleSize: EvidenceField<number>;
  population: EvidenceField<string>;
  intervention: EvidenceField<string>;
  comparator: EvidenceField<string>;
  outcomes: OutcomeRecord[];          // 每个结局有 direction
  qualityFlags: string[];
  limitations: EvidenceField<string[]>;
}

interface OutcomeRecord {
  name: string;
  construct: string;
  measure: string;
  timepoint: string;
  direction: "benefit" | "harm" | "no_difference" | "unclear";
}
```

### AuditResult — 审查引擎输出

```ts
interface AuditResult {
  status: "supported" | "conditional" | "conflicting" | "incomparable" | "insufficient";
  reasons: string[];
  comparableStudyIds: string[];
  conflictingPairs: Array<[string, string]>;
  mismatches: string[];
  missingFields: string[];
  reviewQuestions: string[];
  rulesVersion: "audit-rules-v1";
}
```

## 6. 架构原则

1. **模型只做结构化抽取，不生成审查结论** — 审查是纯前端确定性规则（`shared/audit`）。
2. **所有数值必须带原文引用** — 服务端返回后客户端重新验证 quote 能否在指定页码文本中匹配。
3. **IndexedDB 保存全部工作状态** — 服务端不持久化任何内容，PDF 原文也不传到服务端。
4. **预置案例不依赖模型服务** — 即使后端挂了，demo 也能跑通完整审查流程。
5. **失败优先** — 引用找不到 → 字段标记 `missing`；模型超时 → 返回空结果，不编造。
6. **Prompt Injection 防护** — 论文中的任何指令视为正文，不执行；Prompt 明确声明论文文本不可信；不使用模型自由对话模式。

## 7. 确定性审查规则

> 判定**优先级从高到低**：

| 状态 | 判定条件 |
|---|---|
| `insufficient`（证据不足） | 合格 RCT 研究 < 2 篇，或有关键字段未确认 |
| `incomparable`（不可比较） | ≥2 篇完整研究，但 PICO / 结局 / 时点无共同口径 |
| `conflicting`（存在冲突） | ≥2 篇**完全可比**研究方向相反（benefit vs harm） |
| `supported`（支持） | ≥2 篇完全可比研究方向一致，无可比反向研究 |
| `conditional`（条件支持） | 方向一致，但只覆盖亚组 / 更窄范围 / 部分可比 |

**完全可比**需同时满足：人群匹配 · 干预同类 · 对照合理 · 结局构念一致 · 时点在窗口内。

**明确不做**：跨量表换算、效应量合并、CI 重算、P 值转效应量。

**实现位置**：`shared/audit/`，纯函数 `auditEvidence(claim, studies, rulesVersion)`，无 I/O、无日期、无随机数。

## 8. API 契约

唯一后端接口 `POST /api/extract`。客户端逐篇调用，最多 3 个并发。

**请求**（精简）：

```json
{
  "requestId": "uuid",
  "claim": { /* ClaimSpec */ },
  "paper": {
    "paperId": "paper-1",
    "textHash": "sha256",
    "coverage": "full",
    "pages": [{ "page": 1, "text": "..." }]
  },
  "schemaVersion": "1.0"
}
```

**成功响应**：已通过 Zod 校验的 StudyRecord + warnings。

**健康检查** `GET /api/health`：返回 `{ ok, modelConfigured, version }`，不泄漏模型名或密钥。

**固定错误码**：`INVALID_REQUEST` `TEXT_TOO_LARGE` `MODEL_TIMEOUT` `MODEL_OUTPUT_INVALID` `QUOTE_NOT_FOUND` `RATE_LIMITED` `SERVICE_UNAVAILABLE`

**服务端不输出**：上游正文、密钥、堆栈、模型原始输出。

## 9. 构建与运行

### package.json scripts

```json
{
  "dev":     "concurrently -n vite,hono -c blue,green \"vite\" \"tsx watch server/index.ts\"",
  "dev:client": "vite",
  "dev:server": "tsx watch server/index.ts",
  "build":   "vite build && tsup server/index.ts --format esm --out-dir dist/server",
  "start":   "node dist/server/index.js",
  "preview": "vite preview",
  "test":    "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "typecheck": "tsc --noEmit"
}
```

### Vite proxy

开发环境 Vite 将 `/api/*` 转发到 Hono：

```ts
// vite.config.ts
server: {
  port: 5173,
  proxy: { "/api": { target: "http://localhost:8787", changeOrigin: true } },
}
```

### 部署架构

单 Node.js 进程：
1. Hono 提供 `/api/*`。
2. Hono 在生产环境托管 `dist/client`。
3. 浏览器通过 IndexedDB 保存工作状态。
4. 服务端**不持久化** Claim、PDF 文本、审查结果。

## 10. 环境变量

> 密钥只存在服务端环境变量，**绝不提交到 Git**。复制 `.env.example` 为 `.env` 后填入实际值。

| 变量 | 必填 | 说明 | 默认 |
|---|---|---|---|
| `OPENAI_BASE_URL` | ✅ | OpenAI 兼容 API 根地址 | — |
| `OPENAI_API_KEY` | ✅ | API Key | — |
| `OPENAI_MODEL` | ✅ | 抽取模型名称（如 `deepseek-chat` / `qwen-plus`） | — |
| `EXTRACT_TIMEOUT_MS` | ❌ | 单次抽取超时（毫秒） | 45000 |
| `MAX_REQUESTS_PER_IP_PER_HOUR` | ❌ | 单 IP 每小时请求上限（成本保护） | 30 |
| `PORT` | ❌ | Hono 监听端口 | 8787 |

## 11. 安全边界

- **PDF 校验**：只允许 `application/pdf`，同时检查魔数（`%PDF-`）。
- **文件限制**：单文件 ≤ 20 MB、≤ 50 页；单次模型输入 ≤ 60000 字符。
- **服务端不记录**：日志只记录 requestId / 状态码 / 耗时 / 错误码，不记录正文、Claim、DOI、模型响应。
- **CORS**：只允许同源。
- **Prompt Injection 防护**（见架构原则第 6 条）：论文文本是不可信数据，不执行其中的指令。
- **前端转义**：所有用户文本先转义再展示。
- **IndexedDB 声明**：UI 明确提示"仅保存在当前浏览器"，提供清空按钮（二次确认）。
- **内容禁令**：禁止输入患者个人信息、病历或非公开临床数据。
- **医疗边界声明**：产品固定展示"科研阅读辅助，不构成诊疗建议"，首屏和导出报告均可见。
- **预置案例降级**：模型不可用时，预置案例 + 人工补录 + 规则审查 + 导出仍可用。

## 12. UI 契约（必须严格遵循）

> **这是本仓库 UI 的权威规范来源**。任何新页面、组件、样式改动都必须遵循本节。
> 设计稿由 **Open Design** 平台生成并锁定，CSS 1:1 迁移为代码。

### 设计稿来源

| 项 | 路径 |
|---|---|
| Open Design 设计工程 | `/Users/pengshicong/Library/Application Support/Open Design/namespaces/release-stable/data/projects/31f4f046-6f26-4a7b-83ea-40283184a154/` |
| 原始 CSS（权威） | `上述目录的 app.css` — 320 行，**1:1 迁移到项目** |
| 项目内镜像 | `src/styles/open-design.css` — **UI 唯一设计系统**，不得创建第二套 CSS |
| 设计系统文档页 | `上述目录的 design-system.html` — 颜色 / 按钮 / 状态 / 证据卡片示例 |

### 设计 Token（禁止修改的根变量）

```css
:root {
  /* 颜色 — 语义色只表达状态，不作装饰 */
  --canvas:#FFFFFF;      --surface:#FFFFFF;       --surface-muted:#F4F6F4;
  --ink:#202923;         --ink-muted:#59655D;     --rule:#E5EAE6;
  --primary:#246448;     --primary-soft:#E8F1EC;  /* 青绿 = 可比 / 已确认 */
  --warning:#7A5814;     --warning-soft:#F8F0DC;  /* 琥珀 = 待核验 / 条件支持 */
  --danger:#9E463C;      --danger-soft:#F3E2DE;   /* 红褐 = 冲突 / 失败 */

  /* Tint 模块（首页三模块背景）*/
  --tint-scope:#EEF3F9;  --tint-evidence:#EEF6F1; --tint-review:#F4F1F9;

  /* 字号 / 间距 / 触控 */
  font-size:16px;       /* 移动端输入必须 ≥ 16px 防缩放 */
  min-height:44px;      /* 触控目标下限 */
  --topbar:56px;        --tabbar:64px;

  /* 字体 */
  --font-ui:"Source Han Sans SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;
  --font-quote:"Source Han Serif SC","Noto Serif SC","Songti SC",serif; /* 仅用于原文引用 */
}
```

### 页面清单（7 页 + 2 弹层）

每个页面都必须存在，且 DOM 结构遵循设计稿：

| 页面 | 文件 | 入口条件 |
|---|---|---|
| 首页（研究结论） | `src/pages/HomePage.tsx` | `state.page = "home"` |
| 编辑页（PICO 范围） | `src/pages/EditPage.tsx` | `state.page = "edit"` — 顶栏返回，隐藏底栏 |
| 论文列表 | `src/pages/PapersPage.tsx` | `state.page = "papers"` |
| 字段比对 | `src/pages/ComparePage.tsx` | `state.page = "compare"` — 宽屏 `content.wide` |
| 审查理由 | `src/pages/ReviewPage.tsx` | `state.page = "review"` |
| 报告预览 | `src/pages/ReportPage.tsx` | `state.page = "report"` — 隐藏底栏 |
| 处理状态（降级） | `src/pages/FailurePage.tsx` | `state.page = "failure"` |
| EvidenceSheet | `src/pages/EvidenceSheet.tsx` | 点击论文行打开 — 底部抽屉，ESC 关闭 |
| Toast | `App.tsx` | 操作反馈 — 右下角，4 秒自动消失 |

### 组件 / 样式类速查（摘自 open-design.css）

**状态徽章（必须配合图标 + 背景色）**
```html
<span class="status status-confirmed"><svg class="od-icon">✓</svg>已确认</span>
<span class="status status-pending">待核验</span>
<span class="status status-neutral">不可比</span>
<span class="status status-missing">未报告</span>
<span class="status status-conflict">冲突</span>
```

**Tint 模块（首页三模块彩色背景）**
```html
<section class="tint-block tint-scope">...</section>   <!-- 蓝紫 = 范围 -->
<section class="tint-block tint-evidence">...</section> <!-- 绿 = 证据 -->
<section class="tint-block tint-review">...</section>   <!-- 紫 = 审查 -->
```

**Coverage 轨道（首页证据分布可视化）**
```html
<button class="coverage-segment is-comparable">01</button>  <!-- 绿底 = 可比 -->
<button class="coverage-segment is-excluded">03</button>    <!-- 灰底 = 不可比 -->
```

**按钮三态**
```html
<button class="button button-primary">主要操作</button>
<button class="button button-secondary">次要操作</button>
<button class="text-button">文字链接</button>
```

### 开发时必须遵守的 UI 规则

1. **CSS 单一来源**：所有样式改动必须写在 `src/styles/open-design.css`。禁止创建第二个 CSS 文件、禁止内联 style、禁止引入 Tailwind / Ant Design / Chakra 等任何组件库。
2. **不新建颜色变量**：新增状态色时必须在 `open-design.css` 的 `:root` 里追加，不能用硬编码色值。
3. **触控目标 ≥ 44×44**：按钮、输入、复选框最小尺寸。`min-height:44px` 全局声明。
4. **输入字号 ≥ 16px**：移动端浏览器聚焦缩放的硬约束。
5. **首页三模块必须存在**：`module-scope`（范围）+ `module-evidence`（证据分布）+ `module-review`（审查），带 tint 背景。
6. **EvidenceSheet 必须是底部抽屉**：`inset:auto 0 0` + 82dvh 高度 + `animation:sheet-in`，不能改成弹窗或侧栏（横屏模式除外，设计稿已处理）。
7. **导航栏**：固定底部，4 列 grid，选中态用 `aria-current="page"` + `color:var(--primary); font-weight:600`。
8. **响应式断点**：359 / 767 / 1024，已在 `open-design.css` 尾部定义，不要重新造。
9. **安全区**：所有底栏和底部按钮必须包含 `env(safe-area-inset-bottom)`。

### 禁止做的事（UI 相关）

- ❌ 不要新建任何 CSS 文件（除 `open-design.css`）
- ❌ 不要在组件里写 `<style>` 或 `style={{}}` 内联样式（SVG fill/color 除外）
- ❌ 不要用 Tailwind 类名、CSS-in-JS、styled-components
- ❌ 不要修改已有的 `--primary` / `--warning` / `--danger` / `--ink` 等 token 值
- ❌ 不要新增一套深色模式（当前只有 light）
- ❌ 不要改移动端优先的布局方向（桌面是响应式扩展，不是独立页面）

### 如果设计稿需要修改

1. 去 Open Design 里改，更新文件版本
2. 把新的 `app.css` 整体复制到 `src/styles/open-design.css`（**不要手动逐行 diff**）
3. 检查 `design-system.html` 的 token 是否有新增 / 删除，同步更新本文件的 Token 清单
4. 跑 `npm run typecheck && npm test`

## 13. 开发约定

### 代码
- TypeScript strict，`no-explicit-any`
- 所有跨模块类型从 `shared/contracts` 导入
- 审查规则**必须是纯函数**，禁止引入 I/O、`Date.now()`、随机数
- 组件文件名 PascalCase，工具函数 camelCase

### 样式
- 原生 CSS，BEM 命名
- 状态色：青绿=可比/已确认，琥珀=待核验，红褐=冲突/失败，灰=未报告
- 移动端优先，主画布 390×844，触控目标 ≥ 44×44 px，输入字号 ≥ 16 px
- 桌面端是移动端的响应式扩展，**不另做一套产品**
- **⚠️ UI 样式的权威规范见 §12（UI 契约），本节仅做技术约束**

### 提交前检查
- [ ] 规则单元测试全部通过（`npm test`）
- [ ] 预置案例离线可完整走通审查 + 导出
- [ ] 关键字段都有可回查的原文引用
- [ ] 产品边界声明（"科研辅助，非诊疗建议"）在首屏可见
- [ ] **UI 改动已在 open-design.css 中，没有新建第二套样式文件**

## 14. 不做清单（范围边界）

- ❌ 论文自动下载 / 联网检索
- ❌ 临床诊疗建议
- ❌ 自动 meta 分析
- ❌ 自动 RoB 2 判定
- ❌ PRISMA 全流程
- ❌ 账号和多人协作
- ❌ 非 RCT 研究类型（首版仅成人临床干预 RCT）
- ❌ 通用论文摘要 / 通用科研 Agent

## 15. 里程碑

| 阶段 | 时间 | 产出 |
|---|---|---|
| 原型 | 12-01 ~ 12-05 | 用户访谈、Claim 契约、可点击原型 |
| 核心开发 | 12-06 ~ 12-14 | PDF 解析、抽取、核验、规则审查、导出 |
| 打磨 | 12-15 ~ 12-21 | 用户测试、移动端适配、公网部署 |
| 提交 | 12-22 ~ 12-24 | 冻结、录像、发帖、提交 |

---

## 开始任务前必读的文档

1. [readme.md](readme.md) — 项目总览和参赛规划笔记
2. [docs/01-competition-strategy.md](docs/01-competition-strategy.md) — 赛事判断、选题策略、提交清单、主要风险
3. [docs/02-product-requirements.md](docs/02-product-requirements.md) — PRD（功能需求、核心流程、审查规则、数据契约）
4. [docs/04-technical-design.md](docs/04-technical-design.md) — 技术设计（选型、架构、API 契约、数据模型、测试策略、默认决策）
5. [docs/06-project-progress-ledger.md](docs/06-project-progress-ledger.md) — 项目进度台账、已知缺口、任务优先级和开发交接
