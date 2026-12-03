/**
 * LLM Client — OpenAI 兼容 chat/completions 调用
 *
 * 设计约束（docs/04 §7 + §11）：
 * - Node fetch（18+ 内置），不引入 axios / undici
 * - temperature=0，确定性抽取
 * - 超时 EXTRACT_TIMEOUT_MS（默认 45s）
 * - JSON repair：Zod 校验失败时，提取最大 JSON substring 重试 1 次
 * - 错误分类映射到 APIResponseSchema.error.code 枚举
 */

export interface LLMCallResult {
  rawContent: string;       // 模型原始输出（可能有 markdown 包裹）
  usage?: {                 // token 用量（兼容字段）
    prompt: number;
    completion: number;
    total: number;
  };
  durationMs: number;
}

export type LLMErrorCode =
  | "MODEL_TIMEOUT"
  | "MODEL_OUTPUT_INVALID"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE";

export class LLMError extends Error {
  constructor(public code: LLMErrorCode, message: string) {
    super(message);
    this.name = "LLMError";
  }
}

interface ClientConfig {
  apiKey: string;
  baseUrl: string;      // 例：https://api.deepseek.com/v1
  model: string;
  timeoutMs: number;    // 例：45000
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function callLLM(
  cfg: ClientConfig,
  messages: ChatMessage[]
): Promise<LLMCallResult> {
  const endpoint = cfg.baseUrl.replace(/\/+$/, "") + "/chat/completions";
  const start = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        response_format: { type: "json_object" }, // 要求模型输出 JSON
        messages,
      }),
      signal: ctrl.signal,
    });

    if (resp.status === 429) {
      throw new LLMError("RATE_LIMITED", `模型速率限制 (HTTP 429)`);
    }
    if (resp.status === 401 || resp.status === 403) {
      throw new LLMError("SERVICE_UNAVAILABLE", "API Key 无效");
    }
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new LLMError(
        "SERVICE_UNAVAILABLE",
        `模型服务错误 HTTP ${resp.status}: ${text.slice(0, 200)}`
      );
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };

    const content = data?.choices?.[0]?.message?.content ?? "";
    if (!content.trim()) {
      throw new LLMError("MODEL_OUTPUT_INVALID", "模型返回空内容");
    }

    return {
      rawContent: content,
      usage: data.usage
        ? {
            prompt: data.usage.prompt_tokens ?? 0,
            completion: data.usage.completion_tokens ?? 0,
            total: data.usage.total_tokens ?? 0,
          }
        : undefined,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new LLMError(
        "MODEL_TIMEOUT",
        `模型调用超时（${cfg.timeoutMs}ms）`
      );
    }
    if (err instanceof LLMError) throw err;
    throw new LLMError(
      "SERVICE_UNAVAILABLE",
      `未知错误：${(err as Error).message}`
    );
  } finally {
    clearTimeout(timer);
  }
}

/** JSON Repair — 从模型输出中提取最大 JSON substring */
export function extractJSON(text: string): string {
  // 去掉可能的 markdown 代码块包裹
  let t = text.trim();
  const fenceMatch = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) t = fenceMatch[1].trim();

  // 找到第一个 { 和最后一个 } 之间的内容
  const firstBrace = t.indexOf("{");
  const lastBrace = t.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return t.substring(firstBrace, lastBrace + 1);
  }
  // 尝试数组
  const firstBracket = t.indexOf("[");
  const lastBracket = t.lastIndexOf("]");
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    return t.substring(firstBracket, lastBracket + 1);
  }
  return t;
}

export function parseJSONWithRepair(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const repaired = extractJSON(text);
    return JSON.parse(repaired);
  }
}
