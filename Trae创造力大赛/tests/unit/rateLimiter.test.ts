import { describe, it, expect } from "vitest";
import {
  clientKeyFromHeaders,
  createRateLimiter,
} from "../../server/services/rateLimiter.js";

describe("createRateLimiter", () => {
  it("超过窗口上限后拒绝，并在窗口结束后恢复", () => {
    let time = 1_000_000;
    const limiter = createRateLimiter({
      limit: 2,
      windowMs: 60_000,
      now: () => time,
    });

    expect(limiter.check("ip-a").allowed).toBe(true);
    expect(limiter.check("ip-a").allowed).toBe(true);

    const denied = limiter.check("ip-a");
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBe(60);

    time += 60_000;
    expect(limiter.check("ip-a").allowed).toBe(true);
  });

  it("不同 IP 使用独立配额", () => {
    let time = 0;
    const limiter = createRateLimiter({
      limit: 1,
      windowMs: 60_000,
      now: () => time,
    });

    expect(limiter.check("ip-a").allowed).toBe(true);
    expect(limiter.check("ip-a").allowed).toBe(false);
    expect(limiter.check("ip-b").allowed).toBe(true);
    time += 1;
  });
});

describe("clientKeyFromHeaders", () => {
  it("优先取 X-Forwarded-For 的第一个地址", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.7, 10.0.0.1",
    });
    expect(clientKeyFromHeaders(headers)).toBe("203.0.113.7");
  });

  it("回退到 X-Real-IP，再回退到 unknown", () => {
    expect(
      clientKeyFromHeaders(new Headers({ "x-real-ip": "198.51.100.2" }))
    ).toBe("198.51.100.2");
    expect(clientKeyFromHeaders(new Headers())).toBe("unknown");
  });
});
