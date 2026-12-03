# 证衡项目进度台账与开发交接

> 快照日期：2026-12-01  
> 当前阶段：可运行、可演示的 MVP 原型，核心主链已打通，但医学判定与发布质量尚未达到可提交状态  
> 用途：下一次开发会话直接从此文件接手，不需要重新复盘整个仓库

---

## 1. 项目目标与当前判断

证衡审查的不是论文摘要，而是一条具体医学结论能否被一组 RCT 支持。

核心闭环：

```text
ClaimSpec
→ 导入 RCT
→ 结构化抽取
→ 页码与原文引用回查
→ 人工核验字段
→ 确定性规则审查
→ 五态结论与追问
→ Markdown 备忘
```

当前判断：

- 页面、导航、演示数据、PDF 上传、真实模型抽取、IndexedDB、规则审查和报告导出均有实现。
- PDF 上传主链已在真实浏览器中完成一次模型实测：上传 `data/demo/test-study.pdf` 后，论文列表由 4 篇变为 5 篇，模型为 `deepseek-flash`，耗时约 4549 ms。
- 产品目前最薄弱的不是 UI，而是证据字段完整性和审查规则正确性。
- 在修复结局/时点比较、字段确认语义和空工作区流程之前，不应把当前结果视为可信医学审查结论。

整体完成度估算：

| 维度 | 估算完成度 | 判断 |
|---|---:|---|
| 产品定位与文档 | 90% | 定位、PRD、技术设计和 UI 契约完整 |
| 页面与交互骨架 | 80% | 7 页、底部导航、EvidenceSheet、Toast 均已存在 |
| 主链可运行性 | 70% | 上传、真实模型抽取、审查、导出可走通 |
| 证据模型与人工核验 | 35% | 结局/方向/时点缺少字段级核验 |
| 确定性审查规则 | 40% | 状态机存在，但没有比较完整 PICO 和 Claim 方向 |
| 本地优先与隐私 | 35% | IndexedDB 只保存 StudyRecord，PDF 文本实际上传服务端 |
| 测试与质量保障 | 35% | 9 个规则单测、1 个上传 E2E，缺少集成与移动端验收 |
| 生产部署 | 20% | 可构建，但 Hono 尚未托管 `dist/client` |
| 比赛提交准备 | 30% | 功能未冻结，Session ID、截图、视频和部署记录未归档 |

综合估计：**当前完成度约 55%，属于“主链可演示原型”，不是“可提交可信 MVP”。**

---

## 2. BPMN 与流程资产

- [BPMN 2.0 源文件](./diagrams/06-current-end-to-end.bpmn)
- [BPMN PNG 预览](./diagrams/06-current-end-to-end.png)
- [BPMN SVG 预览](./diagrams/06-current-end-to-end.svg)

BPMN 使用目标业务流建模，覆盖：

- 工作区恢复与首次进入
- Claim/PICO 可审查性
- PDF 导入与解析失败
- 模型不可用与人工补录
- 引用回查和未报告降级
- 关键字段人工确认
- 确定性审查、查看理由与导出

注意：BPMN 中标注的“应自动加载演示案例”“关键字段全部确认后才能审查”属于目标流程；当前实现尚未在所有路径满足，具体差距见第 5 节。

---

## 3. 当前代码地图

| 模块 | 入口文件 | 当前职责 |
|---|---|---|
| 应用壳与路由 | `src/app/App.tsx` | 顶部栏、底部导航、页面切换、Toast、EvidenceSheet |
| 顶层状态与业务编排 | `src/store/useAppStore.ts` | Claim、Study、Audit、导入状态、IndexedDB 和规则调用 |
| 页面 | `src/pages/*.tsx` | 首页、编辑、论文、比对、审查、报告、失败和证据抽屉 |
| API 客户端 | `src/api/client.ts` | `/api/health`、`/api/upload`、`/api/extract` |
| 共享契约 | `shared/contracts/index.ts` | Claim、EvidenceField、StudyRecord、AuditResult 和 API Schema |
| 审查引擎 | `shared/audit/index.ts` | 纯函数五态裁定、可比性分类、冲突配对和追问 |
| 服务端 | `server/index.ts` | Hono 健康检查、PDF 上传解析、结构化抽取接口 |
| 模型客户端 | `server/services/llmClient.ts` | OpenAI 兼容调用、超时和错误分类 |
| Prompt | `server/services/promptBuilder.ts` | 版本化结构化抽取 Prompt |
| 引用校验 | `server/services/quoteVerifier.ts` | 页码与原文连续子串匹配 |
| 本地存储 | `src/services/storage/db.ts` | IndexedDB 当前工作区读写 |
| 演示数据 | `data/demo/preoperative-music.ts` | 4 篇已核验研究及预计算结果 |
| 单元测试 | `tests/unit/audit.test.ts` | 规则主路径和边界 |
| E2E | `tests/e2e/pdf-upload.spec.ts` | 真实 PDF、Vite 代理、服务端解析和抽取请求 |

当前架构：

```text
React 单页应用
  ├─ IndexedDB: Claim + StudyRecord[] + AuditResult
  ├─ Hono /api/upload: 服务端 PDF.js 解析
  ├─ Hono /api/extract: Prompt + 模型 + Zod + 引用回查
  └─ shared/audit: 浏览器内纯函数审查
```

设计目标中的架构：

```text
React 单页应用
  ├─ 浏览器 PDF.js
  ├─ IndexedDB: PaperDocument + StudyRecord + 确认状态
  ├─ Hono /api/extract: 只接收必要文本
  └─ shared/audit: 浏览器内纯函数审查
```

---

## 4. 已完成、部分完成与未完成

状态定义：

- `已完成`：主路径已实现，并有代码或实测证据。
- `部分完成`：有可运行实现，但不符合契约或存在关键缺口。
- `未完成`：尚未实现或只有占位交互。
- `高风险`：当前实现可能输出错误医学结论或违反隐私承诺。

### 4.1 功能状态

| ID | 功能 | 状态 | 当前证据 | 主要缺口 |
|---|---|---|---|---|
| F-01 | 移动优先应用壳 | 已完成 | 7 页、4 列底栏、编辑/报告页隐藏底栏 | 部分内联样式违反 UI 契约 |
| F-02 | 首页三模块 | 已完成 | 范围、证据分布、当前审查均有 tint 模块 | 首屏缺少医疗边界声明 |
| F-03 | 编辑 Claim/PICO | 部分完成 | 可编辑结论及五个人群/干预范围 | 未编辑预期效应方向；`scopeStatus` 不更新 |
| F-04 | 预置案例 | 部分完成 | 4 篇研究，当前规则结果为“条件支持” | 首次打开不自动加载，默认是空工作区 |
| F-05 | PDF 上传与解析 | 部分完成 | 真实 PDF 上传成功；3 页文本进入抽取 | 服务端解析，全文上传；单篇导入；限额与文档不一致 |
| F-06 | 模型结构化抽取 | 已完成 | 真实 `deepseek-flash` 抽取成功 | 引用字段确认语义仍需修复 |
| F-07 | Zod/API 契约 | 部分完成 | 请求、StudyRecord、AuditResult 均有 Schema | Outcome 没有 EvidenceField/quotes/status |
| F-08 | 引用回查 | 部分完成 | 规范化连续子串匹配 | 只检查部分字段；`confirmed` 空引用不会降级 |
| F-09 | 字段人工核验 | 部分完成 | EvidenceSheet 可编辑设计、样本、PICO | 不能编辑结局、方向、时点；“确认所有字段”可批量确认 AI 值 |
| F-10 | 证据矩阵/比对 | 部分完成 | 人群、干预、结局、时点、效应字段可切换 | 实际只显示首个 Outcome；筛选依赖规则结果 |
| F-11 | 确定性审查 | 高风险 | 五态结果、理由、冲突对、追问均有输出 | 未比较结局构念、时点、样本量和 Claim 效应方向 |
| F-12 | 审查理由页 | 部分完成 | 理由、不可比原因、缺失字段和追问可展示 | 受规则缺口影响，理由可能不完整或错误 |
| F-13 | 报告导出 | 部分完成 | 页面预览、复制、下载 Markdown | 未完整包含所有引用、不可比原因、缺失字段和质量边界 |
| F-14 | IndexedDB 自动保存 | 部分完成 | Claim、StudyRecord、AuditResult 可恢复 | 未保存 PaperDocument/完整页文本；不恢复页面路由 |
| F-15 | 模型失败降级 | 部分完成 | 失败页、演示案例入口和 Toast 存在 | 上传解析结果未持久化；人工补录入口不完整 |
| F-16 | 清空工作区 | 已完成 | 二次确认和 IndexedDB 删除 | 清空后状态写回存在竞态风险，可低优先级处理 |
| F-17 | 真实浏览器 E2E | 已完成 | 上传测试 PDF 并新增论文的 Playwright 用例通过 | 仅覆盖单条上传主路径 |

### 4.2 工程与交付状态

| 项目 | 状态 | 说明 |
|---|---|---|
| TypeScript strict | 已完成 | `npm run typecheck` 通过 |
| 规则单元测试 | 部分完成 | 9 个测试通过，但未覆盖结局/时点/Claim 方向 |
| PDF 上传 E2E | 已完成 | 1 个用例通过；真实上传，Mock 模型输出 |
| 生产构建 | 已完成 | `npm run build` 通过 |
| 生产启动 | 未完成 | `npm start` 根路径 404，Hono 未托管 `dist/client` |
| ESLint | 未完成 | 有脚本但仓库中未发现有效 ESLint 配置 |
| 移动端验收 | 未完成 | 无 320/390/430/横屏 Playwright 用例 |
| 公网部署 | 未完成 | 无正式 URL、日志或回滚记录 |
| 数据隐私验收 | 高风险 | UI 声称“不上传服务器”，实际上传 PDF 并由服务端解析 |

---

## 5. 已知问题与风险

### P0-01：审查规则没有完整比较 PICO

- 位置：`shared/audit/index.ts`
- 事实：可比性只比较人群、干预和对照。
- 事实：结局构念、量表、时点在规则中未参与。
- 事实：研究方向和 `claim.effectDirection` 未比较。
- 后果：错误 Claim 仍可能得到 `supported`。
- 必须修复，否则产品核心主张不成立。

### P0-02：Outcome 不是带证据的字段

- 位置：`shared/contracts/index.ts`
- 事实：`OutcomeRecord` 没有 `status`、`origin`、`quotes`。
- 后果：方向、量表、时点无法被确认或回查。
- 这会导致“所有数值和结论都有原文锚定”无法成立。

### P0-03：引用校验可被 `confirmed` 绕过

- 位置：`server/services/quoteVerifier.ts`
- 事实：只有空引用且状态为 `unverified` 时才降级为 `missing`。
- 后果：模型返回 `confirmed` 但引用全不存在时，字段可能保持有效。

### P0-04：未确认字段不阻止最终裁定

- 位置：`shared/audit/index.ts`
- 事实：未确认 Study 会被过滤，但只要剩余两篇被标记确认，引擎仍可输出最终状态。
- 目标：任一研究存在关键字段未确认时，应停留在待核验或明确返回证据不足。

### P0-05：空工作区不能直接完成上传抽取

- 位置：`src/store/useAppStore.ts`、`src/pages/PapersPage.tsx`
- 事实：新浏览器默认空 Claim，上传后 `APIRequestSchema.parse()` 会失败。
- 当前绕过：手动加载演示案例或先填写完整 Claim。
- 目标：首次打开自动载入案例；空 Claim 下禁用导入并给出明确引导。

### P0-06：PDF 隐私与架构契约不一致

- 位置：`src/api/client.ts`、`server/index.ts`、`src/pages/PapersPage.tsx`
- 事实：页面称数据仅保存当前浏览器，实际整份 PDF 上传 `/api/upload`。
- 目标：PDF.js 移到浏览器，将 `PaperDocument` 存入 IndexedDB。

### P0-07：EvidenceSheet 使用原始 HTML 渲染

- 位置：`src/pages/EvidenceSheet.tsx`
- 事实：引用文本经字符串替换后传给 `dangerouslySetInnerHTML`。
- 后果：恶意 PDF 文本可注入 HTML。
- 目标：拆分为 React 文本片段和安全 `<mark>` 节点。

### P0-08：生产服务不托管前端

- 位置：`server/index.ts`
- 事实：构建生成 `dist/client`，但 Hono 只启动 API。
- 实测：生产服务 `/api/health` 为 200，`/` 为 404。

### P1 问题

- 单篇上传，不支持一次 3 至 6 篇和最多 3 并发。
- 文件限制为 15 MB，文档要求 20 MB；未校验 50 页上限。
- 无重复 DOI/textHash 去重，无抽取缓存。
- `rate limit` 环境变量已读取但未实现限流。
- `MODEL_OUTPUT_INVALID` 响应包含模型原始输出片段，违反错误响应约束。
- Prompt 修复重试实际上只是再次解析同一输出，没有真正发起修复调用。
- 失败页重试只是 Toast；人工补录没有论文级表单。
- 非活动页面 `src/tabs/*` 与未引用 `src/styles/global.css` 仍存在。
- 多处内联样式违反 `AGENTS.md` 的单一 CSS 来源要求。
- 首屏没有固定展示“科研阅读辅助，不构成诊疗建议”。
- PDF.js 服务端仍输出 `standardFontDataUrl` 警告，当前不影响解析。

---

## 6. 下次开发直接接手的顺序

### Sprint A：先修产品正确性

1. **P0-01 / P0-02 / P0-03 / P0-04：完成证据与审查语义闭环。**
   - 将 Outcome 改为 EvidenceField 或增加等价的引用与确认结构。
   - 让规则比较完整 PICO、结局构念、时点和 Claim 效应方向。
   - 任一关键字段未确认时禁止最终裁定。
   - 引用无效时无条件降级，不允许 AI 自报 `confirmed`。
   - 必须新增红灯测试后修复。

2. **P0-05：修复首次进入与空 Claim 上传。**
   - 无 IndexedDB 时自动加载预置案例。
   - Claim 非 reviewable 时禁用导入并显示明确原因。
   - 增加 Playwright 用例覆盖“全新浏览器直接上传被正确阻止”。

3. **P0-07：修复 EvidenceSheet 注入风险。**
   - 禁止原始 HTML 拼接。
   - 保留引用高亮和页码锚定。

### Sprint B：恢复本地优先架构

4. **P0-06：PDF 解析迁回浏览器。**
   - 解析、页号、文本偏移和哈希都在浏览器完成。
   - IndexedDB 保存 `PaperDocument`。
   - `/api/extract` 只接收抽取所需文本。
   - 删除或明确废弃 `/api/upload`。

5. **补齐上传约束。**
   - 3 至 6 篇批量选择。
   - 单篇 20 MB、50 页、60000 字符。
   - 3 并发限制、失败重试、重复文件提示。

### Sprint C：发布闭环

6. **P0-08：生产静态托管。**
   - Hono 托管 `dist/client`。
   - SPA fallback 返回 `index.html`。
   - 生产 `/`、`/api/health` 和核心流程 E2E 通过。

7. **报告与 UI 契约。**
   - 报告加入完整原文引用、不可比原因、缺失字段、质量提示和规则版本。
   - 清除内联样式和第二套 CSS。
   - 首屏及报告固定展示医疗边界声明。

8. **提交材料。**
   - 公网 URL、部署截图、Session ID、开发截图、演示视频和用户反馈。

---

## 7. 可执行任务清单

| Task ID | 优先级 | 任务 | 验收标准 |
|---|---|---|---|
| T-001 | P0 | 首次打开自动载入演示案例 | 清空 IndexedDB 后刷新，首页显示 4 篇示例研究 |
| T-002 | P0 | 空 Claim 禁止上传并引导 | 不加载案例直接点导入时，明确提示先完成 Claim |
| T-003 | P0 | Outcome 增加证据/确认结构 | Schema、抽取、UI、规则和报告全部贯通 |
| T-004 | P0 | 完整 PICO 可比性规则 | 结局或时点不同不能返回 supported |
| T-005 | P0 | Claim 方向参与裁定 | Claim=benefit 且研究一致为 harm 时不能返回 supported |
| T-006 | P0 | 未确认字段阻断裁定 | 任一关键字段未确认时不产生最终五态结果 |
| T-007 | P0 | 引用为空无条件降级 | AI 返回 confirmed 但无有效引用时仍为 missing |
| T-008 | P0 | 安全高亮原文 | 恶意 HTML 字符串只作为文本展示 |
| T-009 | P0 | 浏览器 PDF 解析与持久化 | 刷新后仍能回看页文本与引用；服务端无 PDF 全文上传 |
| T-010 | P0 | 生产静态托管 | `npm run build && npm start` 后 `/` 可打开 |
| T-011 | P1 | 批量 PDF 导入 | 3 至 6 篇可逐篇显示状态，并发不超过 3 |
| T-012 | P1 | 失败重试与人工补录 | 失败论文可重试或完整人工录入 PICO/Outcome |
| T-013 | P1 | 去重与缓存 | 相同 textHash 不重复调用模型 |
| T-014 | P1 | 限流与错误脱敏 | 超限返回固定码，不泄漏模型原始输出 |
| T-015 | P1 | 移动端 E2E | 320/390/430 和横屏无横向溢出 |
| T-016 | P1 | 报告完整性 | 包含引用、缺失字段、不可比原因、质量提示和边界声明 |
| T-017 | P1 | UI 契约清理 | 无内联样式、无第二 CSS、首屏边界声明可见 |
| T-018 | P1 | 部署与比赛证据 | 公网链接、截图、视频、Session ID 可追溯 |

---

## 8. 当前验证基线

最近一次已验证命令：

```bash
npm run typecheck
npm test
npm run build
PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:e2e
```

最近一次结果：

- TypeScript：通过
- Vitest：9/9 通过
- Vite + tsup 构建：通过
- Playwright：1/1 通过
- 浏览器真实模型上传：通过，`deepseek-flash`，约 4549 ms
- 浏览器错误日志：空

当前开发服务：

- Vite：`http://127.0.0.1:5173`
- Hono：`http://127.0.0.1:8787`
- `/api/health`：`{"ok":true,"modelConfigured":true,"version":"1.0.0"}`

环境提示：

- Playwright 默认 Chromium 未完成下载。当前 E2E 使用系统 Chrome：

```bash
PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:e2e
```

- 也可以在网络允许时执行 `npx playwright install chromium`，之后直接运行 `npm run test:e2e`。

---

## 9. 开发约束与不可破坏决定

- 模型只抽取，不生成最终审查结论。
- 审查规则必须是 `shared/audit` 中的纯函数。
- 不引入数据库、账号、多人协作、联网检索或 meta 分析。
- 所有关键字段必须可回到页码和原文。
- “未报告”和“不可比较”必须显式展示。
- PDF 原始文件默认不持久化，完整 PDF 不上传服务端。
- 服务端不记录正文、Claim、DOI 或模型原始输出。
- UI 样式只修改 `src/styles/open-design.css`。
- 不新增第二套 CSS、不使用内联 style、不引入组件库。
- 移动端输入字号不得小于 16 px，触控目标不得小于 44 px。
- 首屏和报告固定展示“科研阅读辅助，不构成诊疗建议”。

---

## 10. 完成定义

在标记 MVP 完成前，必须同时满足：

- [ ] 全新浏览器自动进入完整预置案例。
- [ ] 无模型时预置案例、人工修订、规则审查和导出均可完成。
- [ ] 完整 PICO、结局构念、时点、样本量和 Claim 方向进入规则。
- [ ] 任一关键字段未确认时不输出最终医学结论。
- [ ] 所有关键值有页码和可匹配原文。
- [ ] 引用失败无条件降级为未报告/待核验。
- [ ] PDF 在浏览器解析并保存到 IndexedDB。
- [ ] 3 至 6 篇 PDF 导入、失败重试和人工补录可用。
- [ ] `npm run typecheck && npm test && npm run build && npm run test:e2e` 全部通过。
- [ ] 320、390、430 px 和横屏主流程通过。
- [ ] 生产环境可直接打开并完成示例流程。
- [ ] 报告包含引用、规则版本、缺失字段、不可比原因和边界声明。
- [ ] 至少 3 个 Session ID、3 张开发截图和 1 至 5 分钟视频已归档。

---

## 11. 下一次会话建议开场

可直接使用以下交接提示：

> 继续开发证衡。先阅读 `AGENTS.md`、`docs/06-project-progress-ledger.md` 和 `docs/diagrams/06-current-end-to-end.bpmn`。从 T-001、T-002 开始修复首次进入和空 Claim 上传；随后按 T-003 至 T-007 完成 Outcome 证据模型、完整 PICO 规则、Claim 方向比较和引用失败降级。先写失败测试，再修改实现。

