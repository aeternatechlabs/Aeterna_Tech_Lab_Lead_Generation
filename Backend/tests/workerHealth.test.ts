import { describe, expect, it } from "vitest";
import { evaluateWorkerHeartbeat } from "../src/services/workerHealth.service";

describe("worker heartbeat health evaluation", () => {
  it("reports offline when key is missing or TTL expired", () => {
    expect(evaluateWorkerHeartbeat(null, -2).status).toBe("offline");
    expect(evaluateWorkerHeartbeat("{}", 0).online).toBe(false);
  });

  it("reports online when heartbeat is fresh and status is ready", () => {
    const now = Date.now();
    const raw = JSON.stringify({
      pid: 12345,
      startedAt: new Date(now - 60_000).toISOString(),
      lastBeatAt: new Date(now - 5_000).toISOString(),
      activeQueues: ["company-sync"],
      status: "ready",
    });

    const res = evaluateWorkerHeartbeat(raw, 25, now);
    expect(res.online).toBe(true);
    expect(res.status).toBe("online");
    expect(res.pid).toBe(12345);
  });

  it("reports stale when lastBeatAt is older than 30 seconds", () => {
    const now = Date.now();
    const raw = JSON.stringify({
      pid: 12345,
      startedAt: new Date(now - 120_000).toISOString(),
      lastBeatAt: new Date(now - 45_000).toISOString(),
      activeQueues: ["company-sync"],
      status: "ready",
    });

    const res = evaluateWorkerHeartbeat(raw, 10, now);
    expect(res.online).toBe(false);
    expect(res.status).toBe("stale");
  });
});
