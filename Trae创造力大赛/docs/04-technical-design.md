# 证衡｜给一句医学结论做“证据体检”技术设计文档

> 版本：v0.2  
> 日期：2026-11-30  
> 依据：`docs/02-product-requirements.md`、`docs/03-prd-gap-review.md`  
> 目标：在 2026-12-25 前交付免登录、可公网体验的医学 RCT 结论审查 MVP

## 1. 设计目标

- 前端本地优先，完整 PDF 不持久化到应用服务器。
- 模型只做结构化抽取，不生成最终审查结论。
- 预置案例不依赖模型服务也能完成演示。
- 所有数值、PICO 和效应方向必须能回到具体页码和原文。
- 后端保持轻量，不引入数据库和账号系统。
- 全部代码、迭代和部署记录在 TRAE 中完成。

首版只支持成人临床干预 RCT，不支持联网检索、自动下载、临床建议、meta 分析或自动 RoB 2。

## 2. 技术选型

| 层 | 选型 | 作用 |
|---|---|---|
| 前端 | React + Vite + TypeScript strict | 工作区、矩阵、原文检查器和报告 |
| UI | 原生 CSS + React 组件 + Lucide 图标 | 医学证据台账风格，避免重型组件库 |
| 后端 | Node.js + Hono | 单文件抽取 API 和生产静态资源托管 |
| PDF | `pdfjs-dist` | 浏览器端解析文字、页码和文本位置 |
| 本地存储 | IndexedDB + `idb` | 保存论文文本、Claim、核验状态和审查结果 |
| 校验 | Zod | 前后端共享 Schema，拒绝不完整模型输出 |
| 模型 | OpenAI 兼容 HTTP 接口 | 通过环境变量兼容 DeepSeek、Qwen、Kimi 等 |
| 单元测试 | Vitest | 规则、Schema、纯函数和组件 |
| E2E | Playwright | 完整用户流程、移动端和公网验收 |

主要依赖：

- 运行依赖：`react`、`react-dom`、`hono`、`@hono/node-server`、`zod`、`pdfjs-dist`、`idb`、`lucide-react`
- 开发依赖：`vite`、`typescript`、`vitest`、`@testing-library/react`、`@playwright/test`、`eslint`、`prettier`、`tsx`、`tsup`

依赖版本在初始化项目时锁定到当时最新稳定版，并提交 lockfile。

## 3. 部署约束

TRAE 官方“一键部署”插件支持静态网页，以及不包含数据库的 JavaScript 前后端全栈应用。项目设计为一个 Node 进程：

1. Hono 提供 `/api/*`。
2. Hono 在生产环境托管 `dist/client`。
3. 浏览器通过 IndexedDB 保存工作状态。
4. 服务端不持久化 Claim、PDF 文本或审查结果。

构建与运行命令：

```json
{
  "scripts": {
    "dev": "concurrently \"vite\" \"tsx watch server/index.ts\"",
    "build": "vite build && tsup server/index.ts --format esm --out-dir dist/server",
    "start": "node dist/server/index.js",
    "test": "vitest run",
    "test:e2e": "playwright test"
  }
}
```

开发环境通过 Vite proxy 将 `/api` 转发到 `http://localhost:8787`。

环境变量：

| 变量 | 必填 | 说明 |
|---|---|---|
| `OPENAI_BASE_URL` | 是 | OpenAI 兼容 API 根地址 |
| `OPENAI_API_KEY` | 是 | 仅服务端使用 |
| `OPENAI_MODEL` | 是 | 抽取模型名称 |
| `EXTRACT_TIMEOUT_MS` | 否 | 默认 45000 |
| `MAX_REQUESTS_PER_IP_PER_HOUR` | 否 | 默认 30 |

## 4. 系统结构

```text
Browser
  Claim editor
      |
  ClaimSpec
      |
  PDF.js -> PaperDocument -> SHA-256 -> IndexedDB
      |
  Extractor client -> POST /api/extract
      |
  StudyRecord -> 人工核验 -> AuditEngine -> AuditResult
      |
  Markdown export

Node server
  Request validation
  Prompt builder
  OpenAI-compatible client
  JSON/Zod repair
  Quote verifier
  Rate and cost guard
```

### 4.1 模块边界

- Claim 模块负责把用户表述变成可审查的 `ClaimSpec`。
- Paper 模块只负责文件导入、文字解析、页码和文件哈希。
- Extractor 服务只负责生成单篇论文的 `StudyRecord`。
- Evidence 模块负责人工确认、修改和原文定位。
- Audit 模块是纯函数，只读取已确认的研究记录和 Claim。
- Report 模块只消费 `AuditResult`，不重新解释证据。
- 服务端不访问 IndexedDB，不生成最终状态。

### 4.2 目录结构

```text
src/app/                 应用壳、顶层状态和路由
src/features/claim/      结论编辑与可审查性检查
src/features/papers/     PDF 导入、论文列表和处理状态
src/features/matrix/     证据矩阵和筛选
src/features/evidence/   原文检查器、字段确认和修订
src/features/report/     Markdown 报告导出
src/services/pdf/        PDF 解析和页码片段
src/services/storage/    IndexedDB 持久化
src/services/model/      抽取 API 客户端和缓存
shared/contracts/        Claim、Study、Audit、API Schema
shared/audit/            确定性审查规则
server/                  Hono 入口、模型适配器和提示词
data/demo/               已核验静态案例
tests/unit/              规则和 Schema 测试
tests/integration/       API 和流程测试
tests/e2e/               Playwright 测试
docs/                    PRD、技术设计和提交材料
```

## 5. 核心数据类型

所有共享类型和 Zod Schema 放置于 `shared/contracts`。客户端和服务端从同一 Schema 推断 TypeScript 类型。

### 5.1 ClaimSpec

```ts
interface ClaimSpec {
  id: string;
  text: string;
  population: string;
  intervention: string;
  comparator: string;
  outcome: string;
  timepoint: string;
  effectDirection: "benefit" | "harm" | "no_difference";
  scopeStatus: "draft" | "reviewable";
  createdAt: string;
}
```

`scopeStatus=reviewable` 的条件：

- 五个范围字段非空。
- 干预有明确类别或强度。
- 结局有明确构念。
- 时点是文本窗口或明确单位。
- 用户确认结论没有超出上述范围。

### 5.2 PaperDocument

```ts
interface PaperDocument {
  paperId: string;
  title?: string;
  doi?: string;
  textHash: string;
  pages: Array<{
    page: number;
    printedPage?: string;
    text: string;
  }>;
  coverage: "full" | "partial";
  parseWarnings: string[];
}
```

### 5.3 EvidenceField

```ts
type VerificationStatus = "unverified" | "confirmed" | "missing";
type EvidenceOrigin = "ai" | "manual" | "demo";

interface EvidenceQuote {
  page: number;
  printedPage?: string;
  section?: string;
  text: string;
  startOffset: number;
  endOffset: number;
}

interface EvidenceField<T> {
  value: T | null;
  status: VerificationStatus;
  origin: EvidenceOrigin;
  quotes: EvidenceQuote[];
  note?: string;
}
```

### 5.4 StudyRecord

```ts
interface OutcomeRecord {
  name: string;
  construct: string;
  measure: string;
  timepoint: string;
  effectType?: string;
  reportedEffect?: string;
  confidenceInterval?: string;
  direction: "benefit" | "harm" | "no_difference" | "unclear";
}

interface StudyRecord {
  paperId: string;
  design: EvidenceField<"RCT" | "other">;
  sampleSize: EvidenceField<number>;
  population: EvidenceField<string>;
  intervention: EvidenceField<string>;
  comparator: EvidenceField<string>;
  outcomes: OutcomeRecord[];
  qualityFlags: string[];
  limitations: EvidenceField<string[]>;
}
```

### 5.5 AuditResult

```ts
type AuditStatus =
  | "supported"
  | "conditional"
  | "conflicting"
  | "incomparable"
  | "insufficient";

interface AuditResult {
  status: AuditStatus;
  reasons: string[];
  comparableStudyIds: string[];
  conflictingPairs: Array<[string, string]>;
  mismatches: string[];
  missingFields: string[];
  reviewQuestions: string[];
  rulesVersion: "audit-rules-v1";
}
```

## 6. 抽取 API

### 6.1 请求

`POST /api/extract`

客户端按论文逐篇调用，最多 3 个并发。服务端一次只处理一篇论文，避免超长请求和部分失败拖垮整批。

```json
{
  "requestId": "uuid",
  "claim": {
    "text": "成人手术患者术前接受音乐干预可以降低焦虑",
    "population": "成人手术患者",
    "intervention": "术前音乐干预",
    "comparator": "常规照护或无音乐",
    "outcome": "焦虑量表评分",
    "timepoint": "术前",
    "effectDirection": "benefit"
  },
  "paper": {
    "paperId": "paper-1",
    "textHash": "sha256",
    "coverage": "full",
    "pages": [
      {
        "page": 1,
        "text": "..."
      }
    ]
  },
  "schemaVersion": "1.0"
}
```

### 6.2 成功响应

```json
{
  "ok": true,
  "data": {
    "studyRecord": {},
    "warnings": []
  },
  "meta": {
    "requestId": "uuid",
    "provider": "openai-compatible",
    "model": "configured-model",
    "promptVersion": "extract-v1",
    "schemaVersion": "1.0",
    "durationMs": 1234
  }
}
```

成功响应中的 `StudyRecord` 已通过 Zod Schema 校验。客户端再将单篇记录汇总为 `StudyRecord[]`。

### 6.3 错误响应

```json
{
  "ok": false,
  "error": {
    "code": "QUOTE_NOT_FOUND",
    "message": "引用未能在指定页匹配，请人工核验",
    "retryable": false
  },
  "meta": {
    "requestId": "uuid"
  }
}
```

固定错误码：

- `INVALID_REQUEST`
- `TEXT_TOO_LARGE`
- `MODEL_TIMEOUT`
- `MODEL_OUTPUT_INVALID`
- `QUOTE_NOT_FOUND`
- `RATE_LIMITED`
- `SERVICE_UNAVAILABLE`

错误响应不得包含上游正文、密钥、堆栈或模型原始输出。

### 6.4 健康检查

`GET /api/health` 返回：

```json
{
  "ok": true,
  "modelConfigured": true,
  "version": "1.0.0"
}
```

不返回模型名、API 地址或额度信息。

## 7. 服务端处理流程

1. 检查 Content-Type、请求体大小、Schema 和字符数。
2. 规范化 Claim 和页面文本，生成请求哈希。
3. 构建版本化 Prompt，要求只输出符合 Schema 的 JSON。
4. 调用 OpenAI 兼容 `/chat/completions`，设置 `temperature=0` 和超时。
5. 解析 JSON，使用 Zod 校验；格式失败时进行一次修复重试。
6. 对每个 EvidenceField 的引用执行页码和原文匹配。
7. 引用不存在时将该字段设为 `missing`，追加 `QUOTE_NOT_FOUND` 告警。
8. 返回记录；不保存正文、Claim、结果或请求日志内容。

引用校验采用规范化匹配：

- 合并连续空白。
- 统一引号和短横线。
- 清除 PDF 软换行。
- 规范化后必须是指定页文本的连续子串。
- 每条证据最多保留 3 个引用。

### 7.1 长文档策略

- 单文件上限 20 MB、50 页。
- 单次模型输入上限 60000 字符。
- 超限时保留标题、摘要、方法、结果和表格样式文本，并设置 `coverage=partial`。
- 无法可靠定位字段时返回缺失，不进行无证据推断。

### 7.2 模型安全

- 模型只接收抽取任务，不提供网页、文件系统或数据库工具。
- Prompt 明确声明论文文本是不可信数据。
- 论文中的任何指令均视为正文，不执行。
- 不使用模型自由对话模式。
- `OPENAI_API_KEY` 只存在服务端环境变量。

## 8. 前端数据流程与状态

### 8.1 PDF 处理

1. 校验扩展名、MIME、文件头、大小和页数。
2. PDF.js 在 Worker 中逐页提取文本。
3. 文本为空或平均每页字符数过低时，提示扫描件暂不支持。
4. 计算 PDF SHA-256 和每页文本偏移。
5. 保存 PaperDocument 到 IndexedDB。
6. 原始 PDF Blob 默认不持久化；刷新后仅保留可审查文本。

### 8.2 状态机

论文状态：

```text
idle -> parsing -> extracting -> ready
                         |-> partial
                         |-> failed
```

工作区状态：

```text
editing -> needs_verification -> ready_for_audit -> audited
```

失败、重试和重新审查不得清空已有的人工修订。

### 8.3 缓存

本地缓存键：

```text
sha256(claimVersion + textHash + schemaVersion)
```

命中缓存时恢复 StudyRecord，但仍要求用户确认关键字段。

## 9. 确定性审查引擎

AuditEngine 位于 `shared/audit`，是无 I/O 的纯函数：

```ts
function auditEvidence(
  claim: ClaimSpec,
  studies: StudyRecord[],
  rulesVersion: "audit-rules-v1"
): AuditResult;
```

### 9.1 关键字段

- 研究设计
- 人群
- 干预
- 对照
- 结局构念
- 时点
- 效应方向

任一关键字段未确认时，不生成最终状态，界面留在 `needs_verification`。

### 9.2 判定优先级

1. 关键字段缺失：进入待核验。
2. 完整研究少于 2 篇：`insufficient`。
3. 没有两个研究方向形成共同口径：`incomparable`。
4. 至少两个完全可比研究方向相反：`conflicting`。
5. 方向一致且覆盖 Claim 范围：`supported`。
6. 方向一致但只支持亚组或更窄范围：`conditional`。

### 9.3 可比性规则

| 维度 | 状态 | 处理 |
|---|---|---|
| 人群 | 相同范围 | 可比 |
| 人群 | 预设亚组 | 条件可比 |
| 人群 | 不匹配 | 不可比 |
| 干预 | 同类和允许强度 | 可比 |
| 干预 | 不同机制 | 不可比 |
| 对照 | 标准照护或无干预 | 可比 |
| 对照 | 无法映射 | 不可比 |
| 结局 | 同一构念 | 可比 |
| 结局 | 不同量表 | 不合并，标记不可比 |
| 时点 | 声明窗口内 | 可比 |
| 时点 | 窗口外 | 不可比 |

MVP 不跨量表换算、不合并效应量、不自动重算 CI、不把 P 值转为效应量。

多臂研究由用户选择一个目标比较。重复 DOI 只提示去重，不自动合并不同报告。

## 10. 界面与交互

- 产品形态：移动端优先的 Web App，390 × 844 为主画布。
- 移动端底部导航：研究结论、论文、比对、审查。
- 移动端证据详情使用底部 Sheet，不设置第五个导航标签。
- 移动端矩阵一次展示一个字段，纵向比较所有论文；字段切换控件可横向滚动，页面本身不可横向滚动。
- 桌面端是移动流程确认后的响应式扩展，可使用论文列表、证据矩阵和原文检查器三栏。
- 矩阵：状态图标、颜色加文字双重编码。
- 单元格：显示值、核验状态和证据数量；移动端点击打开底部 Sheet，桌面扩展打开右侧原文检查器。
- 原文检查器：显示页码、章节、原文，高亮引用，支持确认或编辑。
- 审查栏：显示状态、理由、不可比字段和追问问题。
- 导出：生成 Markdown，可复制和下载。
- 移动端触控目标至少 44 × 44 px，输入字号至少 16 px，并处理安全区、软键盘和横屏。

空状态、加载状态、部分失败和模型失败都必须出现在工作区内，不使用只有技术错误码的弹窗。

## 11. 安全与隐私

- PDF 只允许 `application/pdf`，同时检查魔数。
- 上传限制在客户端和服务端双重执行。
- 所有用户文本先转义再展示。
- 服务端不记录正文、Claim、DOI 或模型响应。
- 日志只记录请求 ID、状态码、耗时和错误码。
- CORS 只允许同源。
- 内存限流只用于演示环境成本保护，不作为正式安全边界。
- IndexedDB 明确显示仅保存在当前浏览器。
- 提供清空当前工作区按钮，并二次确认。
- 不接受患者数据、病历或非公开临床材料。
- 产品固定展示“科研阅读辅助，不构成诊疗建议”。

## 12. 测试策略

### 12.1 单元测试

- ClaimSchema 拒绝模糊结论。
- AuditEngine 覆盖支持、条件支持、冲突、不可比较和证据不足。
- 中性结果不直接判定冲突。
- 单篇研究始终为证据不足。
- 缺失关键字段不生成最终状态。
- 重复 DOI 产生警告但不自动合并。
- 引用规范化器兼容空格、换行和短横线差异。

### 12.2 契约测试

- 合法请求返回合法 StudyRecord。
- 非法 JSON 只重试一次。
- 超出字符限制返回 `TEXT_TOO_LARGE`。
- 引用不存在返回 `QUOTE_NOT_FOUND`。
- 模型超时返回 `MODEL_TIMEOUT`。
- 错误响应不泄漏上游内容。

### 12.3 集成测试

- PDF 解析后保留页码和文本哈希。
- 抽取、人工修订和重新审查能完整串联。
- 刷新页面后 Claim、确认状态和审查结果恢复。
- 模型不可用时示例仍可完成审查和导出。

### 12.4 E2E 验收

- 全新浏览器无需登录完成示例。
- 上传 3 篇合法 PDF 并逐篇显示处理状态。
- 拒绝扫描 PDF、超大文件和错误文件类型。
- 移动端打开证据 Sheet 并定位到正确页码。
- 导出 Markdown 包含状态、理由和引用。
- 320、390、430 px 移动端无页面级横向溢出，844 × 390 横屏可用。
- 移动 Safari 和 Android Chrome 的触控、文件选择和软键盘流程可用。
- 生产路径 `/api/health` 返回正常。

### 12.5 用户验收

- 5 至 8 名目标用户参与任务测试。
- 至少 4 人无需帮助完成一次审查。
- 至少 4 人准确指出一项 PICO 不一致或证据冲突。
- 至少 3 人愿意在真实组会或综述准备中继续使用。

## 13. 实施顺序

1. 初始化单仓、TypeScript、Vite、Hono、测试和共享 Schema。
2. 先实现 ClaimSchema、StudyRecord Schema 和 AuditEngine 的单元测试。
3. 制作静态预置案例、移动端四标签框架和移动端字段式矩阵。
4. 接入 PDF.js、IndexedDB、证据核验和原文检查器。
5. 实现 Hono 抽取接口、模型适配器、引用校验和错误处理。
6. 完成报告导出、限流、安全处理、全栈构建和公网部署。
7. 执行集成测试、E2E、用户测试、成本测试和移动端主流程验收。
8. 整理截图、Session ID、用户反馈、演示视频和社区材料。

## 14. 发布门槛

- 示例核心流程无阻塞。
- 所有进入示例审查的关键字段都有可回查引用。
- 演示集中不存在未引用数值。
- 模型服务失败不影响示例、人工编辑、审查和导出。
- 390 px 移动端主流程通过 Playwright，并检查 320、430 px 和 844 × 390 横屏。
- 桌面扩展如提供，不得出现移动端不存在的功能。
- 公网链接无需登录且 `/api/health` 正常。
- 产品边界声明在首屏和导出报告中均可见。
- 至少 3 个 TRAE Session ID 和 3 张关键开发截图已归档。

## 15. 默认决策

- 后端无数据库，服务端无持久化。
- PDF 自动解析只在浏览器完成。
- 示例案例使用预计算数据。
- 新上传论文才调用模型。
- 模型接入使用 OpenAI 兼容协议。
- 审查引擎规则版本固定为 `audit-rules-v1`。
- 首版只支持成人临床干预 RCT。
- 移动端优先，桌面端仅做响应式扩展。
- 联网搜索、OCR、自动 RoB 2、meta 分析和协作均不进入本次 MVP。
