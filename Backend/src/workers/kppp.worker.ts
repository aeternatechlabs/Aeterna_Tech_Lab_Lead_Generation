import { Worker } from "bullmq";
import { getBullMqConnection } from "../queues/bullmqConnection";
import { QUEUE_NAMES } from "../queues/queueNames";
import {
  getOrCreateKpppConfig,
  syncKpppTenders,
  type KpppSyncJobPayload,
} from "../queues/kpppSchedulerHelper";
import { KpppTender } from "../models/KpppTender";

export function startKpppSyncWorker() {
  const worker = new Worker<KpppSyncJobPayload>(
    QUEUE_NAMES.KPPP_SYNC,
    async (job) => {
      const mode = job.data.mode || "new_tenders";
      const statuses =
        mode === "status_changes" || mode === "reconciliation"
          ? (["PUBLISHED", "CLOSED", "AWARDED"] as const)
          : (["PUBLISHED"] as const);
      const maxPages =
        job.data.maxPages ??
        (mode === "reconciliation" || mode === "historical" ? 10 : 5);

      return syncKpppTenders({
        categories: job.data.categories,
        statuses: [...statuses],
        maxPages,
        triggerType: job.data.triggerType,
        triggeredBy: job.data.triggeredBy,
        forceIfPaused: job.data.triggerType === "manual",
      });
    },
    {
      connection: getBullMqConnection(),
      concurrency: 1,
    },
  );

  worker.on("failed", (job, err) => {
    console.error(`[kppp-sync] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

export { getOrCreateKpppConfig, KpppTender };
