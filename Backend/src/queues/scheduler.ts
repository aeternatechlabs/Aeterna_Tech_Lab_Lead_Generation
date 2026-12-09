import { companySyncQueue } from "./companySync.queue";
import {
  collegeSyncQueue,
  gstBusinessSyncQueue,
  localBusinessQueue,
} from "./ingestionQueues";
import { deduplicationAnalyticsQueue } from "./analyticsQueue";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { Source } from "../models/Source";

export interface DailyScheduleDefinition {
  schedulerId: string;
  pattern: string;
  tz: "Asia/Kolkata";
  description: string;
}

/**
 * Only schedules backed by an implemented live API or an internal maintenance
 * task are listed here. Placeholder/mock/CSV-only connectors must not be
 * advertised as automated live syncs.
 */
export const DAILY_IST_SCHEDULES: DailyScheduleDefinition[] = [
  {
    schedulerId: "daily-company-sync-ist",
    pattern: process.env.SCHED_COMPANY_SYNC_CRON || "0 0 1 * * *",
    tz: "Asia/Kolkata",
    description: "01:00 AM IST — Official MCA company dataset synchronization",
  },
  {
    schedulerId: "daily-enrichment-batch-ist",
    pattern: process.env.SCHED_NEW_ENRICH_CRON || "0 0 5 * * *",
    tz: "Asia/Kolkata",
    description: "05:00 AM IST — Eligible website and public-contact enrichment",
  },
  {
    schedulerId: "daily-stale-and-analytics-ist",
    pattern: process.env.SCHED_STALE_ANALYTICS_CRON || "0 0 6 * * *",
    tz: "Asia/Kolkata",
    description: "06:00 AM IST — Stale data detection and analytics refresh",
  },
  {
    schedulerId: "daily-source-metadata-refresh-ist",
    pattern: process.env.SCHED_METADATA_REFRESH_CRON || "0 45 0 * * *",
    tz: "Asia/Kolkata",
    description: "00:45 AM IST — data.gov.in source metadata freshness check",
  },
  {
    schedulerId: "daily-stale-enrichment-sweep-ist",
    pattern: process.env.SCHED_STALE_ENRICH_CRON || "0 30 6 * * *",
    tz: "Asia/Kolkata",
    description: "06:30 AM IST — Controlled stale-record re-enrichment sweep",
  },
  {
    schedulerId: "periodic-failed-enrichment-retry-ist",
    pattern: process.env.SCHED_FAILED_RETRY_CRON || "0 0 */6 * * *",
    tz: "Asia/Kolkata",
    description: "Every 6h IST — Controlled retry for failed enrichment jobs",
  },
];

/**
 * Exact scheduler IDs found on the wrong queues in the production audit.
 * Remove only these known stale records; never clear an entire queue or
 * enumerate/delete unknown scheduler IDs during startup.
 */
export const MISPLACED_LEGACY_SCHEDULERS = [
  { queue: "gst-business-sync", schedulerId: "daily-enrichment-batch-ist" },
  { queue: "local-business-discovery", schedulerId: "daily-stale-and-analytics-ist" },
  { queue: "college-sync", schedulerId: "daily-source-metadata-refresh-ist" },
] as const;

function computeNextDailyIstRun(hour: number, minute = 0): Date {
  // Compute next occurrence in Asia/Kolkata (+05:30)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const nextIst = new Date(nowIst);
  nextIst.setUTCHours(hour, minute, 0, 0);
  if (nextIst.getTime() <= nowIst.getTime()) {
    nextIst.setUTCDate(nextIst.getUTCDate() + 1);
  }
  return new Date(nextIst.getTime() - istOffsetMs);
}

/**
 * Registers idempotent BullMQ v5 Job Schedulers using upsertJobScheduler.
 * Safe to call repeatedly on worker startup without duplicating schedules.
 */
export async function registerDailyJobSchedulers(): Promise<void> {
  if (process.env.ENABLE_DAILY_SCHEDULERS === "false") {
    console.log("Daily BullMQ job schedulers disabled via ENABLE_DAILY_SCHEDULERS=false.");
    return;
  }

  // Remove legacy schedules that pointed at mock-only or incomplete workers.
  // BullMQ keeps old schedulers in Redis until explicitly removed.
  await Promise.all([
    gstBusinessSyncQueue.removeJobScheduler("daily-gst-business-sync-ist"),
    localBusinessQueue.removeJobScheduler("daily-local-business-discovery-ist"),
    collegeSyncQueue.removeJobScheduler("daily-college-sync-ist"),
    // These IDs are valid analytics schedules but were historically stored
    // under ingestion queues. Remove the misplaced copies before upserting
    // the canonical definitions on deduplication-analytics.
    gstBusinessSyncQueue.removeJobScheduler("daily-enrichment-batch-ist"),
    localBusinessQueue.removeJobScheduler("daily-stale-and-analytics-ist"),
    collegeSyncQueue.removeJobScheduler("daily-source-metadata-refresh-ist"),
  ]);

  const companySource = await Source.findOne({ code: "data_gov_mca" })
    .select("isEnabled")
    .lean();
  const companySyncReady =
    Boolean(companySource?.isEnabled) && Boolean(process.env.DATA_GOV_API_KEY?.trim());

  if (companySyncReady) {
    await companySyncQueue.upsertJobScheduler(
      DAILY_IST_SCHEDULES[0].schedulerId,
      { pattern: DAILY_IST_SCHEDULES[0].pattern, tz: DAILY_IST_SCHEDULES[0].tz },
      {
        name: "scheduled-company-sync",
        data: {
          sourceCode: "data_gov_mca",
          triggerType: "scheduled",
          stateCode: "ALL_INDIA",
          limit: 50,
          maxPages: 1,
        },
      },
    );
  } else {
    await companySyncQueue.removeJobScheduler(DAILY_IST_SCHEDULES[0].schedulerId);
  }

  await deduplicationAnalyticsQueue.upsertJobScheduler(
    DAILY_IST_SCHEDULES[1].schedulerId,
    { pattern: DAILY_IST_SCHEDULES[1].pattern, tz: DAILY_IST_SCHEDULES[1].tz },
    {
      name: "scheduled-enrichment-batch",
      data: {
        task: "batch-enrich-unverified",
        batchLimit: ENRICHMENT_CONFIG.batchSize,
      },
    },
  );

  await deduplicationAnalyticsQueue.upsertJobScheduler(
    DAILY_IST_SCHEDULES[2].schedulerId,
    { pattern: DAILY_IST_SCHEDULES[2].pattern, tz: DAILY_IST_SCHEDULES[2].tz },
    {
      name: "scheduled-stale-analytics",
      data: { task: "stale-check-and-analytics" },
    },
  );

  if (companySyncReady) {
    await deduplicationAnalyticsQueue.upsertJobScheduler(
      DAILY_IST_SCHEDULES[3].schedulerId,
      { pattern: DAILY_IST_SCHEDULES[3].pattern, tz: DAILY_IST_SCHEDULES[3].tz },
      {
        name: "scheduled-source-metadata-refresh",
        data: { task: "refresh-source-metadata" },
      },
    );
  } else {
    await deduplicationAnalyticsQueue.removeJobScheduler(DAILY_IST_SCHEDULES[3].schedulerId);
  }

  await deduplicationAnalyticsQueue.upsertJobScheduler(
    DAILY_IST_SCHEDULES[4].schedulerId,
    { pattern: DAILY_IST_SCHEDULES[4].pattern, tz: DAILY_IST_SCHEDULES[4].tz },
    {
      name: "scheduled-stale-enrichment-sweep",
      data: {
        task: "stale-enrichment-sweep",
        batchLimit: ENRICHMENT_CONFIG.batchSize,
      },
    },
  );

  await deduplicationAnalyticsQueue.upsertJobScheduler(
    DAILY_IST_SCHEDULES[5].schedulerId,
    { pattern: DAILY_IST_SCHEDULES[5].pattern, tz: DAILY_IST_SCHEDULES[5].tz },
    {
      name: "scheduled-failed-enrichment-retry",
      data: {
        task: "retry-failed-enrichment",
        batchLimit: ENRICHMENT_CONFIG.batchSize,
      },
    },
  );

  // Google Places content has storage/caching restrictions and must not be
  // treated as a CRM directory feed. Remove any legacy recurring import.
  await localBusinessQueue.removeJobScheduler("daily-google-places-city-sync-ist");

  if (companySyncReady) {
    await Source.updateOne(
      { code: "data_gov_mca" },
      { $set: { nextScheduledSyncAt: computeNextDailyIstRun(1, 0) } },
    ).catch(() => undefined);
  } else {
    await Source.updateOne(
      { code: "data_gov_mca" },
      { $unset: { nextScheduledSyncAt: 1 } },
    ).catch(() => undefined);
  }

  const activeScheduleCount = DAILY_IST_SCHEDULES.length - (companySyncReady ? 0 : 2);
  console.log(
    `Registered ${activeScheduleCount} active IST BullMQ job schedulers. Company API sync enabled: ${companySyncReady}.`,
  );
}
