import { describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import * as redisCache from "../src/utils/redisCache";
import { createRateLimiter } from "../src/middleware/rateLimit.middleware";
import { ApiError } from "../src/utils/ApiError";

describe("Redis-backed Express rate limiter", () => {
  it("allows requests within window and returns 429 when limit exceeded", async () => {
    const spy = vi
      .spyOn(redisCache, "incrementRateWindow")
      .mockResolvedValueOnce({ count: 1, ttlSeconds: 60 })
      .mockResolvedValueOnce({ count: 3, ttlSeconds: 45 });

    const limiter = createRateLimiter({
      prefix: "rl:test",
      windowSeconds: 60,
      maxRequests: 2,
    });

    const headers: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k] = v;
      },
    } as unknown as Response;

    const req = { ip: "127.0.0.1" } as Request;
    const next1 = vi.fn() as unknown as NextFunction;
    await limiter(req, res, next1);
    expect((next1 as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBeUndefined();
    expect(headers["X-RateLimit-Remaining"]).toBe("1");

    const next2 = vi.fn() as unknown as NextFunction;
    await limiter(req, res, next2);
    const err = (next2 as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(429);
    expect(headers["Retry-After"]).toBe("45");

    spy.mockRestore();
  });
});
