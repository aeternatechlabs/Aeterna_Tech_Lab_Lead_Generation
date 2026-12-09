import { redis } from "../config/redis";

/**
 * Store JSON data in Redis with a Time-To-Live (TTL) in seconds.
 * Uses SET key value EX ttlSeconds so expired keys are evicted automatically.
 */
export async function setCacheJson(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  if (redis.status !== "ready") return;
  await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
}

/**
 * Retrieve and parse cached JSON data from Redis.
 * Returns null on cache miss or if Redis is offline.
 */
export async function getCacheJson<T>(key: string): Promise<T | null> {
  if (redis.status !== "ready") return null;
  const raw = await redis.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function deleteCacheKey(key: string): Promise<void> {
  if (redis.status !== "ready") return;
  await redis.del(key);
}

/**
 * Fixed-window atomic counter for API/provider rate limiting.
 * Increments key and sets EXPIRE only on the first hit in the window.
 */
export async function incrementRateWindow(
  key: string,
  windowSeconds: number,
): Promise<{ count: number; ttlSeconds: number }> {
  if (redis.status !== "ready") {
    return { count: 0, ttlSeconds: windowSeconds };
  }

  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }
  const ttlSeconds = await redis.ttl(key);
  return { count, ttlSeconds };
}

/**
 * Production-safe cursor iteration using SCAN instead of blocking KEYS *.
 */
export async function scanKeysByPattern(
  pattern: string,
  batchSize = 100,
): Promise<string[]> {
  if (redis.status !== "ready") return [];

  const keys: string[] = [];
  let cursor = "0";

  do {
    const [nextCursor, batch] = await redis.scan(
      cursor,
      "MATCH",
      pattern,
      "COUNT",
      batchSize,
    );
    cursor = nextCursor;
    keys.push(...batch);
  } while (cursor !== "0");

  return keys;
}
