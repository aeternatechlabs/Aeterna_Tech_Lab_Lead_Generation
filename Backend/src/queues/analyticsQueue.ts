import { Queue } from "bullmq";
import { getBullMqConnection } from "./bullmqConnection";
import { QUEUE_NAMES } from "./queueNames";

export interface AnalyticsMaintenancePayload {
  task:
    | "refresh-source-metadata"
    | "batch-enrich-unverified"
    | "stale-enrichment-sweep"
    | "retry-failed-enrichment"
    | "stale-check-and-analytics";
  batchLimit?: number;
}

export const deduplicationAnalyticsQueue =
  new Queue<AnalyticsMaintenancePayload>(QUEUE_NAMES.DEDUPLICATION_ANALYTICS, {
    connection: getBullMqConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 3000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  });
