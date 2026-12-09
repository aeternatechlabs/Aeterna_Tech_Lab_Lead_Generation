import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";
import { incrementRateWindow } from "../utils/redisCache";

export function createRateLimiter(options: {
  prefix: string;
  windowSeconds: number;
  maxRequests: number;
}): RequestHandler {
  return async (req, res, next) => {
    try {
      const clientKey = `${options.prefix}:${req.ip || "unknown"}`;
      const { count, ttlSeconds } = await incrementRateWindow(
        clientKey,
        options.windowSeconds,
      );

      if (count > 0) {
        res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
        res.setHeader(
          "X-RateLimit-Remaining",
          String(Math.max(0, options.maxRequests - count)),
        );
      }

      if (count > options.maxRequests) {
        res.setHeader("Retry-After", String(Math.max(1, ttlSeconds)));
        return next(
          new ApiError(
            429,
            "Too many requests. Please wait before trying again.",
            "RATE_LIMIT_EXCEEDED",
          ),
        );
      }

      next();
    } catch {
      // Fail open if Redis is temporarily unavailable so API remains responsive
      next();
    }
  };
}

export const authRateLimiter = createRateLimiter({
  prefix: "rl:auth",
  windowSeconds: 60,
  maxRequests: 20,
});

export const publicFormRateLimiter = createRateLimiter({
  prefix: "rl:public",
  windowSeconds: 60,
  maxRequests: 25,
});
