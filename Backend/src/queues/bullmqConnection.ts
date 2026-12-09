import type { ConnectionOptions } from "bullmq";
import { buildRedisOptions } from "../config/redis";

/**
 * BullMQ workers execute blocking BRPOPLPUSH/BZPOPMIN commands and MUST set
 * maxRetriesPerRequest: null so ioredis never aborts long-lived worker commands.
 */
export function getBullMqConnection(): ConnectionOptions {
  if (process.env.REDIS_URL) {
    const parsed = new URL(process.env.REDIS_URL);
    const db = parsed.pathname ? Number(parsed.pathname.replace("/", "")) : 0;
    return {
      host: parsed.hostname,
      port: Number(parsed.port || 6379),
      username: parsed.username || undefined,
      password: parsed.password || undefined,
      db: Number.isFinite(db) ? db : 0,
      maxRetriesPerRequest: null,
    };
  }

  const opts = buildRedisOptions({ maxRetriesPerRequest: null });
  return {
    host: opts.host,
    port: opts.port,
    password: opts.password,
    db: opts.db,
    maxRetriesPerRequest: null,
  };
}
