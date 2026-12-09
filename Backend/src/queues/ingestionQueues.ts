import { Queue } from "bullmq";
import { getBullMqConnection } from "./bullmqConnection";
import { companySyncQueue } from "./companySync.queue";
import {
  contactEnrichmentQueue,
  contactVerificationQueue,
  websiteDiscoveryQueue,
} from "./enrichmentQueues";
import { deduplicationAnalyticsQueue } from "./analyticsQueue";
import { QUEUE_NAMES } from "./queueNames";

export interface IngestionJobPayload {
  sourceCode: string;
  triggerType: "scheduled" | "manual";
  triggeredBy?: string;
  stateCode?: string;
}

const defaultQueueOpts = {
  connection: getBullMqConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential" as const,
      delay: 2000,
    },
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 500 },
  },
};

export const collegeSyncQueue = new Queue<IngestionJobPayload>(
  QUEUE_NAMES.COLLEGE_SYNC,
  defaultQueueOpts,
);

export const localBusinessQueue = new Queue<IngestionJobPayload>(
  QUEUE_NAMES.LOCAL_BUSINESS_DISCOVERY,
  defaultQueueOpts,
);

export const gstBusinessSyncQueue = new Queue<IngestionJobPayload>(
  QUEUE_NAMES.GST_BUSINESS_SYNC,
  defaultQueueOpts,
);

export interface KpppSyncJobPayload {
  triggerType: "scheduled" | "manual";
  triggeredBy?: string;
  mode?: "new_tenders" | "deadline_changes" | "status_changes" | "historical" | "reconciliation" | "full";
  categories?: Array<"Works" | "Goods" | "Services">;
  maxPages?: number;
}

export const kpppSyncQueue = new Queue<KpppSyncJobPayload>(
  QUEUE_NAMES.KPPP_SYNC,
  defaultQueueOpts,
);

export function getAllIntelligenceQueues(): Queue[] {
  return [
    companySyncQueue,
    gstBusinessSyncQueue,
    localBusinessQueue,
    collegeSyncQueue,
    websiteDiscoveryQueue,
    contactEnrichmentQueue,
    contactVerificationQueue,
    deduplicationAnalyticsQueue,
  ];
}
