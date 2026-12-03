# 证衡项目问题分析报告

> **生成时间**：2026-12-01 19:50
> **测试场景**：PDF 文件上传端到端测试（Computer Use 浏览器自动化）

---

## 一、核心问题：开发服务器频繁崩溃

### 现象
在测试过程中，Vite（前端）和 Hono（后端）进程**多次意外停止**，导致：
- 浏览器显示 `ERR_CONNECTION_REFUSED`
- `/api/upload` 和 `/api/extract` 请求失败
- 需要反复手动重启服务

### 时间线
| 时间 | 事件 |
|---|---|
| 19:36 | 首次启动 `npm run dev`（concurrently） |
| 19:40 | Vite 崩溃，Hono 正常 |
| 19:42 | 重启后，Hono 也崩溃 |
| 19:45 | 分别启动 Vite + Hono，暂时稳定 |
| 19:48 | 再次全部崩溃 |

### 根因分析
1. **`concurrently` 进程管理不稳定**
   - 使用 `concurrently -n vite,hono "vite" "tsx watch server/index.ts"` 启动
   - 一个进程崩溃可能导致另一个也被终止
   - `nohup` + `&` 后台运行方式在 macOS 上可能受系统休眠/资源回收影响

2. **`tsx watch` 文件监听过于敏感**
   - `tsx watch server/index.ts` 会监听所有依赖文件变化
   - 在 AI 编辑代码时，频繁的文件保存触发无限重启
   - 可能导致进程在重启间隙被系统回收

3. **沙箱/权限限制**
   - 部分 Shell 命令在沙箱环境中运行，网络访问受限
   - `curl` 返回 exit code 7（连接失败）可能是沙箱网络隔离导致

---

## 二、Vite Proxy 代理失败

### 现象
- `curl http://localhost:5173/api/health` 返回连接失败
- 浏览器 Network 面板显示 `/api/upload` 请求 `ERR_CONNECTION_REFUSED`
- 但直接访问 `http://localhost:8787/api/health`（后端）也失败

### 配置检查
```ts
// vite.config.ts
server: {
  port: 5173,
  proxy: {
    "/api": {
      target: "http://localhost:8787",
      changeOrigin: true,
      secure: false,
      ws: false,
    },
  },
}
```

### 根因分析
1. **后端未运行是主因**：proxy 本身配置正确，但后端进程崩溃导致代理失败
2. **IPv6 绑定问题**：Vite 默认绑定 `localhost`（IPv6 `::1`），但 curl 可能走 IPv4 `127.0.0.1`
3. **二进制 body 传递**：PDF 上传是 `application/pdf` binary body，Vite proxy 的 `http-proxy` 默认应该支持，但未验证

---

## 三、Computer Use 浏览器自动化问题

### 3.1 DevTools 标签切换失败
- **现象**：点击 `Console` / `Network` / `Application` 标签无响应
- **根因**：DevTools 是独立的 `web-area`，`element_id` 点击事件未正确传递到 DevTools 内部
- **影响**：无法查看 Console 错误日志，诊断困难

### 3.2 浏览器标签页切换错误
- **现象**：点击底部导航"论文"Tab 时，误切换到 `Open Design Cloud` 标签页
- **根因**：`grounding` 返回的坐标基于整个窗口，但窗口内有多个浏览器标签页，坐标映射错误
- **影响**：自动化流程中断，需要人工干预切回

### 3.3 Grounding 定位不稳定
- **现象**：`grounding` 多次返回 `SNAPSHOT_ERROR` 或定位到错误元素
- **根因**：截图捕获失败或 AX tree 与视觉不同步
- **影响**：无法可靠点击目标元素

---

## 四、代码层面发现的问题

### 4.1 pdfjs-dist Node.js 导入方式
**已修复**：从 `await import("pdfjs-dist")` 改为 `createRequire` + `legacy/build/pdf.mjs`

### 4.2 后端返回 `fileSizeBytes: 0`
**现象**：`/api/upload` 响应中 `meta.fileSizeBytes` 为 0
**根因**：`curl --data-binary` 在某些情况下未正确传递 Content-Length，但 `arrayBuffer()` 读取正常，不影响功能

### 4.3 前端错误处理不足
**现象**：上传失败时只显示"未知错误"或"Failed to fetch"
**建议**：增加更详细的错误分类（网络错误、解析错误、AI 错误）

---

## 五、当前服务状态

| 服务 | 端口 | 状态 | PID |
|---|---|---|---|
| Vite | 5173 | ✅ 运行中 | 21442 |
| Hono | 8787 | ✅ 运行中 | 21446 |

> 最后更新时间：2026-12-01 19:52

---

## 六、建议修复方案

### 高优先级
1. **替换 `concurrently` 为分别启动**
   ```json
   "dev": "npm run dev:client & npm run dev:server"
   ```
   或使用 `pm2` 等进程管理工具

2. **增加健康检查自动重启**
   - 前端定时轮询 `/api/health`，失败时显示"服务不可用"
   - 后端增加 `process.on('uncaughtException')` 日志

3. **修复 Vite proxy IPv6/IPv4 问题**
   ```ts
   proxy: {
     "/api": {
       target: "http://127.0.0.1:8787", // 显式 IPv4
       changeOrigin: true,
     },
   }
   ```

### 中优先级
4. **Computer Use 测试改为 Playwright**
   - 当前 Computer Use 在复杂浏览器场景下不稳定
   - 建议用 Playwright 编写 E2E 测试，更可靠

5. **增加上传重试机制**
   - 网络失败时自动重试 1-2 次
   - 显示"重试中..."状态

### 低优先级
6. **完善错误提示**
   - 区分 `NETWORK_ERROR`、`PDF_PARSE_ERROR`、`AI_EXTRACT_ERROR`
   - 提供"重试"和"人工补录"入口

---

## 七、下一步行动

1. ✅ 服务已重启（Vite + Hono 分别启动）
2. ⏳ 等待用户确认是否继续测试，或先修复上述问题
3. 📋 建议优先修复进程稳定性，再尝试 PDF 上传测试

---

## 八、复核与修复记录（2026-12-01）

### 8.1 复核结论

通过 Hono 直连、Vite 代理和 Playwright 浏览器三层复现，确认原报告中的主因需要更正：

1. **开发服务器没有频繁崩溃**
   - Vite 默认只监听 `::1:5173`，访问 `127.0.0.1:5173` 会返回 connection refused。
   - Hono 在 `8787` 端口持续运行，PDF 直连上传和经 Vite 代理上传都能返回 200。

2. **PDF 上传后页面显示“未知错误”的主因是响应契约不匹配**
   - 服务端返回 `{ ok: true, data: { paper }, meta }`。
   - 前端原先按顶层 `{ paper }` 读取，因此 HTTP 200 后仍进入失败分支。

3. **`fileSizeBytes: 0` 不是 Content-Length 丢失**
   - PDF.js 在解析时会转移并分离传入的 `ArrayBuffer`。
   - 解析完成后再次读取 `buffer.byteLength` 会得到 0，应在解析前保存文件大小。

### 8.2 已实施修复

- 前端上传客户端统一解包服务端 `data.paper`，与 `/api/extract` 的响应结构保持一致。
- PDF 上传接口在调用 PDF.js 前保存 `fileSizeBytes`。
- Vite 显式监听 `127.0.0.1:5173`，代理目标改为 `127.0.0.1:8787`，消除 IPv4/IPv6 歧义。
- 新增 Playwright 回归测试：真实上传 `data/demo/test-study.pdf`，断言 3 页文本进入抽取请求并成功加入论文列表。

### 8.3 复验结果

- `npm run typecheck`: 通过。
- `npm test`: 通过。
- `npm run build`: 通过。
- `npm run test:e2e`: 通过。
- `/api/health` 通过 `127.0.0.1` 和 `localhost` 均返回 200。

### 8.4 仍存在的独立问题

全新浏览器工作区默认没有有效 Claim。如果用户未填写结论范围或加载演示案例就直接上传，`APIRequestSchema` 会拒绝抽取请求。该问题属于首次打开未自动载入预置案例及上传前置校验缺失，不属于本次 PDF 上传响应修复范围。
