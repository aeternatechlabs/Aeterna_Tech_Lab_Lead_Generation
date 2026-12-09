import { describe, expect, it } from "vitest";
import {
  DAILY_IST_SCHEDULES,
  MISPLACED_LEGACY_SCHEDULERS,
} from "../src/queues/scheduler";

describe("daily IST BullMQ scheduler definitions", () => {
  it("defines unique scheduler IDs in Asia/Kolkata timezone", () => {
    const ids = DAILY_IST_SCHEDULES.map((s) => s.schedulerId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(DAILY_IST_SCHEDULES.every((s) => s.tz === "Asia/Kolkata")).toBe(true);
    expect(DAILY_IST_SCHEDULES).toHaveLength(6);
  });

  it("includes only implemented company ingestion and internal enrichment maintenance schedules", () => {
    const ids = new Set(DAILY_IST_SCHEDULES.map((s) => s.schedulerId));
    expect(ids.has("daily-source-metadata-refresh-ist")).toBe(true);
    expect(ids.has("daily-company-sync-ist")).toBe(true);
    expect(ids.has("daily-enrichment-batch-ist")).toBe(true);
    expect(ids.has("daily-stale-enrichment-sweep-ist")).toBe(true);
    expect(ids.has("periodic-failed-enrichment-retry-ist")).toBe(true);
    expect(ids.has("daily-gst-business-sync-ist")).toBe(false);
    expect(ids.has("daily-local-business-discovery-ist")).toBe(false);
    expect(ids.has("daily-college-sync-ist")).toBe(false);
  });

  it("uses valid 6-field BullMQ cron patterns starting at 01:00 IST", () => {
    for (const sched of DAILY_IST_SCHEDULES) {
      expect(sched.pattern.split(" ")).toHaveLength(6);
    }
    expect(DAILY_IST_SCHEDULES[0].pattern).toBe("0 0 1 * * *");
    expect(DAILY_IST_SCHEDULES[2].pattern).toBe("0 0 6 * * *");
  });

  it("documents only the exact misplaced legacy scheduler IDs for cleanup", () => {
    expect(MISPLACED_LEGACY_SCHEDULERS).toEqual([
      { queue: "gst-business-sync", schedulerId: "daily-enrichment-batch-ist" },
      { queue: "local-business-discovery", schedulerId: "daily-stale-and-analytics-ist" },
      { queue: "college-sync", schedulerId: "daily-source-metadata-refresh-ist" },
    ]);
  });
});