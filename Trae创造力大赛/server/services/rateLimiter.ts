/**
 * 进程内固定窗口限流 — 单实例部署下保护模型调用成本。
 * 时间源可注入，便于单测；不依赖任何 I/O。
 */
export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string): RateLimitDecision;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const limit = Number.isFinite(options.limit)
    ? Math.max(1, Math.floor(options.limit))
    : 1;
  const windowMs = Math.max(1_000, options.windowMs);
  const now = options.now ?? Date.now;
  const buckets = new Map<string, Bucket>();
  const maxEntries = 10_000;

  return {
    check(key: string): RateLimitDecision {
      const current = now();
      let bucket = buckets.get(key);

      if (!bucket || bucket.resetAt <= current) {
        bucket = { count: 0, resetAt: current + windowMs };
        buckets.set(key, bucket);
      }

      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((bucket.resetAt - current) / 1000)
      );

      if (bucket.count >= limit) {
        return { allowed: false, remaining: 0, retryAfterSeconds };
      }

      bucket.count += 1;

      // 避免长期运行后 Map 无限增长
      if (buckets.size > maxEntries) {
        for (const [bucketKey, value] of buckets) {
          if (value.resetAt <= current) buckets.delete(bucketKey);
        }
      }

      return {
        allowed: true,
        remaining: limit - bucket.count,
        retryAfterSeconds,
      };
    },
  };
}

/** 从代理头中取客户端 IP；取不到时归入 unknown 桶 */
export function clientKeyFromHeaders(headers: {
  get(name: string): string | null;
}): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") ?? "unknown";
}
