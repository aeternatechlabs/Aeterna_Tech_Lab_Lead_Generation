import { redis } from "../config/redis";

export const WORKER_HEARTBEAT_KEY = "worker:heartbeat";
export const WORKER_HEARTBEAT_TTL_SECONDS = 30;
export const WORKER_HEARTBEAT_INTERVAL_MS = 10_000;

export interface WorkerHeartbeatPayload {
  pid: number;
  startedAt: string;
  lastBeatAt: string;
  activeQueues: string[];
  status: "ready" | "stopping";
}

export interface WorkerHealthResult {
  online: boolean;
  status: "online" | "stale" | "offline";
  pid: number | null;
  startedAt: string | null;
  lastBeatAt: string | null;
  activeQueues: string[];
  ttlSeconds: number;
}

export function evaluateWorkerHeartbeat(
  raw: string | null,
  ttlSeconds: number,
  nowMs = Date.now(),
): WorkerHealthResult {
  if (!raw || ttlSeconds <= 0) {
    return {
      online: false,
      status: "offline",
      pid: null,
      startedAt: null,
      lastBeatAt: null,
      activeQueues: [],
      ttlSeconds: Math.max(0, ttlSeconds),
    };
  }

  try {
    const parsed = JSON.parse(raw) as WorkerHeartbeatPayload;
    if (parsed.status === "stopping") {
      return {
        online: false,
        status: "offline",
        pid: parsed.pid,
        startedAt: parsed.startedAt,
        lastBeatAt: parsed.lastBeatAt,
        activeQueues: parsed.activeQueues || [],
        ttlSeconds,
      };
    }

    const ageMs = nowMs - new Date(parsed.lastBeatAt).getTime();
    const isFresh = Number.isFinite(ageMs) && ageMs <= WORKER_HEARTBEAT_TTL_SECONDS * 1000;

    return {
      online: isFresh,
      status: isFresh ? "online" : "stale",
      pid: parsed.pid,
      startedAt: parsed.startedAt,
      lastBeatAt: parsed.lastBeatAt,
      activeQueues: parsed.activeQueues || [],
      ttlSeconds,
    };
  } catch {
    return {
      online: false,
      status: "offline",
      pid: null,
      startedAt: null,
      lastBeatAt: null,
      activeQueues: [],
      ttlSeconds: 0,
    };
  }
}

export async function publishWorkerHeartbeat(
  payload: WorkerHeartbeatPayload,
): Promise<void> {
  if (redis.status !== "ready") return;
  await redis.set(
    WORKER_HEARTBEAT_KEY,
    JSON.stringify(payload),
    "EX",
    WORKER_HEARTBEAT_TTL_SECONDS,
  );
}

export async function clearWorkerHeartbeat(): Promise<void> {
  if (redis.status !== "ready") return;
  await redis.del(WORKER_HEARTBEAT_KEY);
}

export async function getWorkerHealthStatus(): Promise<WorkerHealthResult> {
  if (redis.status !== "ready") {
    return {
      online: false,
      status: "offline",
      pid: null,
      startedAt: null,
      lastBeatAt: null,
      activeQueues: [],
      ttlSeconds: 0,
    };
  }

  const [raw, ttl] = await Promise.all([
    redis.get(WORKER_HEARTBEAT_KEY),
    redis.ttl(WORKER_HEARTBEAT_KEY),
  ]);

  return evaluateWorkerHeartbeat(raw, ttl);
}
