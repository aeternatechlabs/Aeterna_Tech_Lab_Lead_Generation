import { Queue } from "bullmq";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import type { EntityType } from "../types/organisation.types";
import { getBullMqConnection } from "./bullmqConnection";
import { QUEUE_NAMES } from "./queueNames";

export interface EntityEnrichmentJobPayload {
  entityType: EntityType;
  entityId: string;
  forceRefresh?: boolean;
  generation?: number;
}

const enrichmentOpts = {
  connection: getBullMqConnection(),
  defaultJobOptions: {
    attempts: ENRICHMENT_CONFIG.retryAttempts,
    backoff: {
      type: "exponential" as const,
      delay: ENRICHMENT_CONFIG.backoffDelayMs,
    },
    removeOnComplete: { age: 3600, count: 100 },
    removeOnFail: { count: 300 },
  },
};

export const websiteDiscoveryQueue = new Queue<EntityEnrichmentJobPayload>(
  QUEUE_NAMES.WEBSITE_DISCOVERY,
  enrichmentOpts,
);

export const contactEnrichmentQueue = new Queue<EntityEnrichmentJobPayload>(
  QUEUE_NAMES.CONTACT_ENRICHMENT,
  enrichmentOpts,
);

export const contactVerificationQueue = new Queue<EntityEnrichmentJobPayload>(
  QUEUE_NAMES.CONTACT_VERIFICATION,
  enrichmentOpts,
);

export async function getEnrichmentQueueWaitingCount(): Promise<number> {
  const [w1, w2] = await Promise.all([
    websiteDiscoveryQueue.getWaitingCount(),
    contactEnrichmentQueue.getWaitingCount(),
  ]);
  return w1 + w2;
}

export async function enqueueEntityEnrichmentPipeline(
  entityType: EntityType,
  entityId: string,
  options: {
    forceRefresh?: boolean;
    startAtStage?: "website_discovery" | "contact_extraction";
    generation?: number;
  } = {},
): Promise<{ queued: boolean; jobId?: string; reason?: string }> {
  const stagePrefix =
    options.startAtStage === "contact_extraction" ? "contact" : "website";
  const genSuffix = options.generation ? `-v${options.generation}` : "";
  const baseJobId = `enrich-${stagePrefix}-${entityType}-${entityId}${genSuffix}`;
  const targetQueue =
    options.startAtStage === "contact_extraction"
      ? contactEnrichmentQueue
      : websiteDiscoveryQueue;

  const existingJob = await targetQueue.getJob(baseJobId);
  if (existingJob) {
    const state = await existingJob.getState();
    if (state === "active" || state === "waiting" || state === "delayed") {
      return { queued: false, jobId: baseJobId, reason: `already_${state}` };
    }
    // Remove finished/failed job so legitimate refresh or retry is never silently dropped
    await existingJob.remove().catch(() => undefined);
  }

  const job = await targetQueue.add(
    options.startAtStage === "contact_extraction"
      ? "enrich-contacts"
      : "discover-website",
    {
      entityType,
      entityId,
      forceRefresh: Boolean(options.forceRefresh),
      generation: options.generation,
    },
    { jobId: baseJobId },
  );

  return { queued: true, jobId: String(job.id ?? baseJobId) };
}
