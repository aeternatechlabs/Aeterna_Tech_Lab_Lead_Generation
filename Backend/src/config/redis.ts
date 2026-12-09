import Redis, { type RedisOptions } from "ioredis";

export function buildRedisOptions(overrides: RedisOptions = {}): RedisOptions {
  const port = Number(process.env.REDIS_PORT || 6379);
  const db = Number(process.env.REDIS_DB || 0);

  return {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number.isFinite(port) ? port : 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number.isFinite(db) ? db : 0,
    lazyConnect: true,
    retryStrategy(times) {
      // Exponential backoff capped at 3 seconds so local dev stays responsive
      return Math.min(times * 200, 3000);
    },
    ...overrides,
  };
}

export function createRedisClient(
  clientName: string,
  overrides: RedisOptions = {},
): Redis {
  const redisUrl = process.env.REDIS_URL;
  const options = buildRedisOptions(overrides);

  const client = redisUrl
    ? new Redis(redisUrl, {
        lazyConnect: options.lazyConnect,
        retryStrategy: options.retryStrategy,
        maxRetriesPerRequest: options.maxRetriesPerRequest,
      })
    : new Redis(options);

  client.on("ready", () => {
    console.log(`Redis [${clientName}] connected and ready.`);
  });

  client.on("error", (err) => {
    // Log message only so credentials in URLs/options are never printed
    console.warn(`Redis [${clientName}] error: ${err.message}`);
  });

  return client;
}

export const redis = createRedisClient("app-cache");

export async function connectRedis(): Promise<boolean> {
  try {
    if (redis.status === "ready") return true;
    await redis.connect();
    await redis.ping();
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.warn(
      `Redis unavailable at startup (${message}). Caching/queues will stay offline until Redis is running.`,
    );
    return false;
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redis.status === "end" || redis.status === "wait") return;
  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  }
}

export async function getRedisHealth(): Promise<{
  status: string;
  pingMs?: number;
}> {
  if (redis.status !== "ready") {
    return { status: redis.status };
  }
  try {
    const start = Date.now();
    await redis.ping();
    return { status: "ready", pingMs: Date.now() - start };
  } catch {
    return { status: "error" };
  }
}
