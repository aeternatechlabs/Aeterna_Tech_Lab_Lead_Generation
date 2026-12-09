import { Worker, type Queue } from "bullmq";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Contact } from "../models/Contact";
import {
  discoverEntityWebsite,
  enrichEntityPublicContacts,
} from "../services/enrichment.service";
import { verifyAndScoreEntity } from "../services/verification.service";
import { getBullMqConnection } from "../queues/bullmqConnection";
import {
  contactEnrichmentQueue,
  contactVerificationQueue,
  type EntityEnrichmentJobPayload,
} from "../queues/enrichmentQueues";
import { QUEUE_NAMES } from "../queues/queueNames";
import type { EntityType } from "../types/organisation.types";
import { getAutomationConfig } from "../services/providerBudget.service";

async function setEntityEnrichmentState(
  entityType: EntityType,
  entityId: string,
  enrichmentOutcome: string,
  errorMessage?: string,
  generation?: number,
) {
  const now = new Date();
  let nextEligibleAt: Date | null = null;
  if (enrichmentOutcome === "completed_no_contacts") {
    nextEligibleAt = new Date(
      now.getTime() + ENRICHMENT_CONFIG.noContactCooldownDays * 24 * 60 * 60 * 1000,
    );
  } else if (enrichmentOutcome === "completed_with_contacts") {
    nextEligibleAt = new Date(
      now.getTime() + ENRICHMENT_CONFIG.staleAfterDays * 24 * 60 * 60 * 1000,
    );
  } else if (
    enrichmentOutcome === "failed_provider" ||
    enrichmentOutcome === "failed_extraction"
  ) {
    nextEligibleAt = new Date(now.getTime() + 15 * 60 * 1000);
  }

  const update: Record<string, unknown> = {
    $set: {
      enrichmentOutcome,
      lastEnrichedAt: now,
      ...(nextEligibleAt ? { nextEligibleAt } : {}),
      ...(errorMessage ? { lastEnrichmentError: errorMessage } : {}),
    },
    ...(enrichmentOutcome !== "in_progress"
      ? { $unset: { enrichmentLeaseUntil: "" } }
      : {}),
    ...(enrichmentOutcome === "failed_provider" ||
    enrichmentOutcome === "failed_extraction"
      ? { $inc: { enrichmentAttemptCount: 1 } }
      : {}),
    ...(enrichmentOutcome.startsWith("completed_")
      ? { $setOnInsert: {}, }
      : {}),
  };
  if (enrichmentOutcome.startsWith("completed_")) {
    (update.$set as Record<string, unknown>).enrichmentAttemptCount = 0;
    (update.$set as Record<string, unknown>).lastEnrichmentError = undefined;
    delete update.$setOnInsert;
  }

  const filter = {
    _id: entityId,
    ...(generation !== undefined ? { enrichmentGeneration: generation } : {}),
  };
  if (entityType === "company") {
    await Company.updateOne(filter, update);
  } else if (entityType === "business") {
    await Business.updateOne(filter, update);
  } else {
    await College.updateOne(filter, update);
  }
}

async function enqueueChainedStage(
  queue: Queue<EntityEnrichmentJobPayload>,
  jobName: string,
  jobId: string,
  payload: EntityEnrichmentJobPayload,
) {
  const existing = await queue.getJob(jobId);
  if (existing) {
    const st = await existing.getState();
    if (st === "active" || st === "waiting" || st === "delayed") return;
    await existing.remove().catch(() => undefined);
  }
  await queue.add(jobName, payload, { jobId });
}

export function startEnrichmentAndVerificationWorkers(): Worker[] {
  const connection = getBullMqConnection();

  const websiteWorker = new Worker<EntityEnrichmentJobPayload>(
    QUEUE_NAMES.WEBSITE_DISCOVERY,
    async (job) => {
      const { entityType, entityId, forceRefresh, generation } = job.data;
      if (!(await getAutomationConfig()).automationEnabled) {
        await setEntityEnrichmentState(entityType, entityId, "pending", undefined, generation);
        return { skipped: true, reason: "global_automation_paused" };
      }
      await setEntityEnrichmentState(entityType, entityId, "in_progress", undefined, generation);

      try {
        const result = await discoverEntityWebsite(
          entityType,
          entityId,
          Boolean(forceRefresh),
          String(job.id || ""),
        );

        if (result.budgetExhausted) {
          await setEntityEnrichmentState(entityType, entityId, "pending");
          return { skipped: true, reason: "budget_exhausted" };
        }

        if (result.website) {
          await enqueueChainedStage(
            contactEnrichmentQueue,
            "enrich-contacts",
            `contact-enrich-${entityType}-${entityId}${generation ? `-v${generation}` : ""}`,
            { entityType, entityId, forceRefresh, generation },
          );
        } else {
          const hasSnippetContacts = await Contact.exists({
            entityType,
            entityId,
            enrichmentStatus: { $ne: "suppressed" },
          });
          await setEntityEnrichmentState(
            entityType,
            entityId,
            hasSnippetContacts ? "completed_with_contacts" : "completed_no_contacts",
            undefined,
            generation,
          );
          await enqueueChainedStage(
            contactVerificationQueue,
            "verify-and-score",
            `verify-${entityType}-${entityId}${generation ? `-v${generation}` : ""}`,
            { entityType, entityId, generation },
          );
        }
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Website discovery failed";
        await setEntityEnrichmentState(entityType, entityId, "failed_provider", msg, generation);
        throw err;
      }
    },
    {
      connection,
      concurrency: ENRICHMENT_CONFIG.concurrency,
      limiter: { max: ENRICHMENT_CONFIG.tavilyMaxRpm, duration: 60_000 },
    },
  );

  const contactWorker = new Worker<EntityEnrichmentJobPayload>(
    QUEUE_NAMES.CONTACT_ENRICHMENT,
    async (job) => {
      const { entityType, entityId, forceRefresh, generation } = job.data;
      if (!(await getAutomationConfig()).automationEnabled) {
        await setEntityEnrichmentState(entityType, entityId, "pending", undefined, generation);
        return { skipped: true, reason: "global_automation_paused" };
      }
      try {
        const result = await enrichEntityPublicContacts(
          entityType,
          entityId,
          Boolean(forceRefresh),
          String(job.id || ""),
        );
        await setEntityEnrichmentState(entityType, entityId, result.outcome, undefined, generation);
        await enqueueChainedStage(
          contactVerificationQueue,
          "verify-and-score",
          `verify-${entityType}-${entityId}${generation ? `-v${generation}` : ""}`,
          { entityType, entityId, generation },
        );
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Contact extraction failed";
        await setEntityEnrichmentState(
          entityType,
          entityId,
          "failed_extraction",
          msg,
          generation,
        );
        throw err;
      }
    },
    {
      connection,
      concurrency: ENRICHMENT_CONFIG.concurrency,
      limiter: { max: ENRICHMENT_CONFIG.tavilyMaxRpm, duration: 60_000 },
    },
  );

  const verificationWorker = new Worker<EntityEnrichmentJobPayload>(
    QUEUE_NAMES.CONTACT_VERIFICATION,
    async (job) => {
      const { entityType, entityId } = job.data;
      return verifyAndScoreEntity(entityType, entityId);
    },
    { connection, concurrency: ENRICHMENT_CONFIG.concurrency + 1 },
  );

  return [websiteWorker, contactWorker, verificationWorker];
}
