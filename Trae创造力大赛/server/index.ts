// 加载 .env（Node 22 内置）
try {
  // 本地开发读取 .env；部署环境没有该文件时使用平台注入的环境变量
  process.loadEnvFile?.();
} catch {
  // 忽略缺失的 .env
}

import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  APIRequestSchema,
  HealthResponseSchema,
  StudyRecordSchema,
  type StudyRecord,
} from "@shared/contracts/index.js";
import { buildUserMessage, PROMPT_VERSION, SYSTEM_ROLE } from "./services/promptBuilder.js";
import {
  callLLM,
  parseJSONWithRepair,
  extractJSON,
  type LLMError,
} from "./services/llmClient.js";
import { verifyAllQuotes } from "./services/quoteVerifier.js";
import {
  clientKeyFromHeaders,
  createRateLimiter,
} from "./services/rateLimiter.js";

const app = new Hono();

// ---------- 环境 ----------
const env = {
  OPENAI_API_KEY: process.env["OPENAI_API_KEY"],
  OPENAI_BASE_URL: process.env["OPENAI_BASE_URL"],
  OPENAI_MODEL: process.env["OPENAI_MODEL"],
  EXTRACT_TIMEOUT_MS: Number(process.env["EXTRACT_TIMEOUT_MS"] ?? 45000),
  MAX_REQUESTS_PER_IP_PER_HOUR: Number(process.env["MAX_REQUESTS_PER_IP_PER_HOUR"] ?? 30),
  PORT: process.env["PORT"],
};

const isModelConfigured = () =>
  Boolean(env.OPENAI_API_KEY) &&
  Boolean(env.OPENAI_BASE_URL) &&
  Boolean(env.OPENAI_MODEL);

// ---------- Health ----------
app.get("/api/health", (c) => {
  const body: typeof HealthResponseSchema._type = {
    ok: true,
    modelConfigured: isModelConfigured(),
    version: "1.0.0",
  };
  return c.json(body);
});

// ---------- Extract（核心闭环） ----------
const extractLimiter = createRateLimiter({
  limit: env.MAX_REQUESTS_PER_IP_PER_HOUR,
  windowMs: 60 * 60 * 1000,
});

app.post("/api/extract", async (c) => {
  const startTotal = Date.now();

  // 0. 成本保护：按客户端 IP 限流
  const decision = extractLimiter.check(
    clientKeyFromHeaders(c.req.raw.headers)
  );
  if (!decision.allowed) {
    c.header("Retry-After", String(decision.retryAfterSeconds));
    return c.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED" as const,
          message: "请求过于频繁，请稍后再试",
          retryable: true,
        },
      },
      429
    );
  }

  // 1. 解析 + 校验请求
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { ok: false, error: { code: "INVALID_REQUEST" as const, message: "请求体必须是 JSON", retryable: false } },
      400
    );
  }

  const parsed = APIRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        ok: false,
        error: {
          code: "INVALID_REQUEST" as const,
          message: `请求格式不符合契约: ${parsed.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`,
          retryable: false,
        },
      },
      400
    );
  }
  const req = parsed.data;

  // 2. 字数限制
  const totalChars = req.paper.pages.reduce((acc, p) => acc + p.text.length, 0);
  if (totalChars > 60000) {
    return c.json(
      { ok: false, error: { code: "TEXT_TOO_LARGE" as const, message: `文本总字符 ${totalChars} 超出 60000 上限`, retryable: false } },
      413
    );
  }

  // 3. 模型配置检查
  if (!isModelConfigured()) {
    return c.json(
      { ok: false, error: { code: "SERVICE_UNAVAILABLE" as const, message: "模型服务未配置 (.env 缺少 API Key / Base URL / Model)", retryable: true } },
      503
    );
  }

  // 4. 构建 Prompt
  const userMessage = buildUserMessage(req);
  const messages = [
    { role: "system" as const, content: SYSTEM_ROLE },
    { role: "user" as const, content: userMessage },
  ];

  // 5. 调用模型
  let llmResult;
  try {
    llmResult = await callLLM(
      {
        apiKey: env.OPENAI_API_KEY!,
        baseUrl: env.OPENAI_BASE_URL!,
        model: env.OPENAI_MODEL!,
        timeoutMs: env.EXTRACT_TIMEOUT_MS,
      },
      messages
    );
  } catch (err) {
    const e = err as LLMError;
    const retryable = e.code === "MODEL_TIMEOUT" || e.code === "RATE_LIMITED" || e.code === "SERVICE_UNAVAILABLE";
    const status = e.code === "MODEL_TIMEOUT" ? 504 : e.code === "RATE_LIMITED" ? 429 : 503;
    return c.json(
      { ok: false, error: { code: e.code as any, message: e.message, retryable } },
      status
    );
  }

  // 6. 解析 JSON + Zod 校验（失败后修复重试一次）
  let parsedStudy;
  try {
    const obj = parseJSONWithRepair(llmResult.rawContent);
    parsedStudy = StudyRecordSchema.parse(obj);
  } catch {
    try {
      const cleaned = extractJSON(llmResult.rawContent).replace(/^\uFEFF/, "");
      const obj2 = JSON.parse(cleaned);
      parsedStudy = StudyRecordSchema.parse(obj2);
    } catch {
      return c.json(
        {
          ok: false,
          error: {
            code: "MODEL_OUTPUT_INVALID" as const,
            message: "模型输出无法通过 Schema 校验，请重试",
            retryable: false,
          },
        },
        502
      );
    }
  }

  // 7. 引用校验（模型自称的 origin / paperId 不可信，统一按请求重写）
  const { study: verifiedStudy, warnings: quoteWarnings } = verifyAllQuotes(
    normalizeModelStudy(parsedStudy, req.paper.paperId),
    req
  );

  // 8. 返回
  const totalDuration = Date.now() - startTotal;
  return c.json({
    ok: true,
    data: {
      studyRecord: verifiedStudy,
      warnings: quoteWarnings,
    },
    meta: {
      requestId: req.requestId,
      provider: "openai-compatible",
      model: env.OPENAI_MODEL,
      promptVersion: PROMPT_VERSION,
      schemaVersion: "1.0",
      durationMs: totalDuration,
    },
  });
});

// ---------- API 兜底：未知接口返回 JSON，不落到前端 SPA ----------
app.all("/api/*", (c) =>
  c.json(
    {
      ok: false,
      error: {
        code: "INVALID_REQUEST" as const,
        message: "接口不存在",
        retryable: false,
      },
    },
    404
  )
);

// ---------- 生产静态托管（存在构建产物时生效） ----------
// 相对服务端文件定位，不依赖进程启动目录
const CLIENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../client");
const CLIENT_INDEX = resolve(CLIENT_DIR, "index.html");
if (existsSync(CLIENT_INDEX)) {
  app.get("*", serveStatic({ root: CLIENT_DIR }));
  // SPA fallback：前端路由刷新时返回 index.html
  app.get("*", serveStatic({ path: CLIENT_INDEX }));
}

// ---------- 模型输出去信任 ----------
// LLM 输出不可信：即使模型把 origin 写成 manual，也一律按 AI 来源参与引用校验；
// paperId 以请求中的规范化 ID 为准，避免同一篇论文出现多个 ID。
function normalizeModelStudy(
  study: StudyRecord,
  paperId: string
): StudyRecord {
  return {
    ...study,
    paperId,
    design: { ...study.design, origin: "ai" },
    sampleSize: { ...study.sampleSize, origin: "ai" },
    population: { ...study.population, origin: "ai" },
    intervention: { ...study.intervention, origin: "ai" },
    comparator: { ...study.comparator, origin: "ai" },
    limitations: { ...study.limitations, origin: "ai" },
    outcomes: study.outcomes.map((o) => ({ ...o, origin: "ai" as const })),
  };
}

// ---------- 启动 ----------
const port = Number(env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: "0.0.0.0" });
console.log(`[hono] http://localhost:${port}`);
