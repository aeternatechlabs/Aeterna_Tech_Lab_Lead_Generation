import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { connectDB } from "../config/db";
import { connectRedis, disconnectRedis } from "../config/redis";
import { ensureDefaultSourcesSeeded } from "../services/sourceSeed.service";
import { startCompanySyncWorker } from "./companySync.worker";
import { startMultiSourceIngestionWorkers } from "./ingestion.worker";
import { startEnrichmentAndVerificationWorkers } from "./enrichment.worker";
import { startAnalyticsMaintenanceWorker } from "./analytics.worker";
import { startKpppSyncWorker } from "./kppp.worker";
import { registerDailyJobSchedulers } from "../queues/scheduler";
import { registerKpppSchedulers } from "../queues/kpppSchedulerHelper";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { runEnrichmentDispatcherTick } from "../services/enrichmentDispatcher.service";
import { enrichCompaniesHouseBatch } from "../services/companiesHouse.service";
import { enrichSamGovBatch } from "../services/samGov.service";
import { enrichKpppBatchContacts } from "../services/kppp.service";
import { enrichColoradoSosBatch } from "../services/coloradoSos.service";
import { enrichTenderbBatch } from "../services/tenderb.service";
import {
  getGoogleSheetsSyncConfig,
  syncAllSectionsToGoogleSheet,
} from "../services/googleSheetsSync.service";
import { recoverGlobalAutomationFromProviderPause } from "../services/providerBudget.service";
import {
  clearWorkerHeartbeat,
  publishWorkerHeartbeat,
  WORKER_HEARTBEAT_INTERVAL_MS,
} from "../services/workerHealth.service";

export async function startWorkers(options?: { embedded?: boolean }): Promise<{
  stop: () => Promise<void>;
}> {
  const embedded = Boolean(options?.embedded);
  const startedAt = new Date().toISOString();
  console.log(`[worker] Booting PID ${process.pid}${embedded ? " (embedded)" : ""}...`);

  if (!embedded) {
    await connectDB();
    const redisReady = await connectRedis();
    if (!redisReady) {
      throw new Error("Redis is required to run BullMQ workers.");
    }
  }

  const recovery = await recoverGlobalAutomationFromProviderPause();
  if (recovery.recovered) {
    console.warn("[worker] Recovered legacy provider-triggered global pause; provider-level disablement remains isolated.");
  }

  await ensureDefaultSourcesSeeded();
  await registerDailyJobSchedulers();
  await registerKpppSchedulers();

  const workers = [
    startCompanySyncWorker(),
    ...startMultiSourceIngestionWorkers(),
    ...startEnrichmentAndVerificationWorkers(),
    startAnalyticsMaintenanceWorker(),
    startKpppSyncWorker(),
  ];

  const activeQueues = workers.map((w) => w.name);

  for (const w of workers) {
    w.on("error", (err) => {
      console.error(`[worker:${w.name}] Worker error:`, err.message);
    });
  }

  const sendBeat = async () => {
    try {
      await publishWorkerHeartbeat({
        pid: process.pid,
        startedAt,
        lastBeatAt: new Date().toISOString(),
        activeQueues,
        status: "ready",
      });
    } catch (err) {
      console.warn(
        "[worker] Failed to publish heartbeat:",
        err instanceof Error ? err.message : err,
      );
    }
  };

  await sendBeat();
  const heartbeatTimer = setInterval(() => {
    void sendBeat();
  }, WORKER_HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();

  let dispatching = false;
  const runDispatcher = async () => {
    if (dispatching) return;
    dispatching = true;
    try {
      const res = await runEnrichmentDispatcherTick();
      if (res.queuedCount > 0) {
        console.log(
          `[dispatcher] Queued ${res.queuedCount} eligible record(s) (waiting=${res.waitingCount}, dailyRemaining=${res.budgetRemainingDaily}).`,
        );
      }
      const [chRes, samRes, kpppRes, coRes, tbRes] = await Promise.all([
        enrichCompaniesHouseBatch(5).catch(() => ({ processed: 0, enriched: 0 })),
        enrichSamGovBatch(5).catch(() => ({ processed: 0, enriched: 0 })),
        enrichKpppBatchContacts(5).catch(() => ({ processed: 0, enrichedCount: 0 })),
        enrichColoradoSosBatch(5).catch(() => ({ processed: 0, enriched: 0 })),
        enrichTenderbBatch(5).catch(() => ({ processed: 0, enriched: 0 })),
      ]);
      if (chRes.enriched > 0 || samRes.enriched > 0 || kpppRes.enrichedCount > 0 || coRes.enriched > 0 || tbRes.enriched > 0) {
        console.log(
          `[dispatcher] Auto-enriched contacts: companiesHouse=${chRes.enriched}/${chRes.processed}, samGov=${samRes.enriched}/${samRes.processed}, kppp=${kpppRes.enrichedCount}/${kpppRes.processed}, coloradoSos=${coRes.enriched}/${coRes.processed}, tenderb=${tbRes.enriched}/${tbRes.processed}`,
        );
      }
      if (getGoogleSheetsSyncConfig().configured) {
        await syncAllSectionsToGoogleSheet().catch((gsErr) => {
          console.warn(
            "[google-sheets] Periodic sync failed:",
            gsErr instanceof Error ? gsErr.message : gsErr,
          );
        });
      }
    } catch (err) {
      console.warn(
        "[dispatcher] Tick failed:",
        err instanceof Error ? err.message : err,
      );
    } finally {
      dispatching = false;
    }
  };

  void runDispatcher();
  const dispatcherTimer = setInterval(() => {
    void runDispatcher();
  }, ENRICHMENT_CONFIG.dispatcherIntervalMs);
  dispatcherTimer.unref();

  console.log(
    `[worker] Ready (PID ${process.pid}). Active queues: [${activeQueues.join(", ")}]`,
  );

  let shuttingDown = false;
  const stop = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(heartbeatTimer);
    clearInterval(dispatcherTimer);
    await clearWorkerHeartbeat().catch(() => undefined);
    await Promise.race([
      Promise.all(workers.map((w) => w.close())),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  };

  if (!embedded) {
    const shutdown = async (signal: string) => {
      console.log(`[worker] Received ${signal}. Draining active jobs...`);
      await stop();
      await disconnectRedis();
      await mongoose.disconnect();
      console.log("[worker] Shutdown complete.");
      process.exit(0);
    };

    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
  }

  return { stop };
}

if (require.main === module) {
  process.on("unhandledRejection", (reason) => {
    console.error("[worker] Unhandled promise rejection:", reason);
  });

  process.on("uncaughtException", (error) => {
    console.error("[worker] Uncaught exception:", error);
    process.exit(1);
  });

  startWorkers().catch((err) => {
    console.error("[worker] Fatal startup failure:", err);
    process.exit(1);
  });
}
