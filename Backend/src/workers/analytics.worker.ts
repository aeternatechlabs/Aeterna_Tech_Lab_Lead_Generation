import { Worker } from "bullmq";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Contact } from "../models/Contact";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { getBullMqConnection } from "../queues/bullmqConnection";
import { enqueueEntityEnrichmentPipeline } from "../queues/enrichmentQueues";
import type { AnalyticsMaintenancePayload } from "../queues/analyticsQueue";
import { QUEUE_NAMES } from "../queues/queueNames";
import { getIntelligenceAnalyticsOverview } from "../services/analytics.service";
import { evaluateEnrichmentEligibility } from "../services/enrichmentEligibility.service";
import { refreshDataGovMcaSourceMetadata } from "../services/sourceFreshness.service";

import type { Model } from "mongoose";
import type { EntityType } from "../types/organisation.types";

const SWEEP_TARGETS: Array<{ entityType: EntityType; model: Model<any> }> = [
  { entityType: "company", model: Company },
  { entityType: "business", model: Business },
  { entityType: "college", model: College },
];

async function enqueueEligibleEntitiesSweep(
  filter: Record<string, unknown>,
  batchLimit: number,
  sort: Record<string, 1 | -1> = { discoveredAt: -1 },
): Promise<{ queuedCount: number; skippedCount: number }> {
  const cap = Math.min(50, Math.max(1, batchLimit));
  const perEntityCap = Math.max(1, Math.ceil(cap / SWEEP_TARGETS.length));
  let queuedCount = 0;
  let skippedCount = 0;

  for (const { entityType, model } of SWEEP_TARGETS) {
    if (queuedCount >= cap) break;
    let entityQueued = 0;
    const candidates = await model
      .find({
        ...filter,
        crmStage: { $ne: "suppressed" },
      })
      .sort(sort)
      .limit(perEntityCap * 3)
      .select("_id crmStage websiteStatus website enrichmentOutcome lastEnrichedAt")
      .lean();

    const ids = candidates.map((c) => c._id);
    const contactedIds = new Set(
      (
        await Contact.distinct("entityId", {
          entityType,
          entityId: { $in: ids },
          enrichmentStatus: { $ne: "suppressed" },
        })
      ).map((oid) => String(oid)),
    );

    for (const doc of candidates) {
      if (queuedCount >= cap || entityQueued >= perEntityCap) break;
      const eligibility = evaluateEnrichmentEligibility({
        ...doc,
        hasContacts: contactedIds.has(String(doc._id)),
      });
      if (!eligibility.eligible) {
        skippedCount += 1;
        continue;
      }
      const res = await enqueueEntityEnrichmentPipeline(entityType, String(doc._id), {
        startAtStage: eligibility.targetStage,
      });
      if (res.queued) {
        queuedCount += 1;
        entityQueued += 1;
      } else {
        skippedCount += 1;
      }
    }
  }

  return { queuedCount, skippedCount };
}

export function startAnalyticsMaintenanceWorker(): Worker {
  const worker = new Worker<AnalyticsMaintenancePayload>(
    QUEUE_NAMES.DEDUPLICATION_ANALYTICS,
    async (job) => {
      if (job.data.task === "refresh-source-metadata") {
        if (!process.env.DATA_GOV_API_KEY?.trim()) {
          return { skipped: true, reason: "DATA_GOV_API_KEY missing" };
        }
        const { metadata } = await refreshDataGovMcaSourceMetadata();
        return {
          refreshed: true,
          resourceId: metadata.resourceId,
          sourceUpdatedAt: metadata.sourceUpdatedAt ?? null,
        };
      }

      if (job.data.task === "batch-enrich-unverified") {
        const limit = job.data.batchLimit || ENRICHMENT_CONFIG.batchSize;
        return enqueueEligibleEntitiesSweep(
          {
            $or: [
              { enrichmentOutcome: { $in: ["pending", null] } },
              { enrichmentOutcome: { $exists: false } },
              { websiteStatus: "unverified" },
            ],
          },
          limit,
          { discoveredAt: -1 },
        );
      }

      if (job.data.task === "stale-enrichment-sweep") {
        const limit = job.data.batchLimit || ENRICHMENT_CONFIG.batchSize;
        const staleEnrichCutoff = new Date(
          Date.now() - ENRICHMENT_CONFIG.staleAfterDays * 24 * 60 * 60 * 1000,
        );
        return enqueueEligibleEntitiesSweep(
          {
            lastEnrichedAt: { $lt: staleEnrichCutoff },
          },
          limit,
          { lastEnrichedAt: 1 },
        );
      }

      if (job.data.task === "retry-failed-enrichment") {
        const limit = job.data.batchLimit || ENRICHMENT_CONFIG.batchSize;
        return enqueueEligibleEntitiesSweep(
          {
            enrichmentOutcome: { $in: ["failed_provider", "failed_extraction"] },
          },
          limit,
          { lastEnrichedAt: 1 },
        );
      }

      // Stale detection (> 60 days without verification) + analytics refresh
      const staleCutoff = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
      const staleFilter = {
        verificationStatus: "verified",
        lastVerifiedAt: { $lt: staleCutoff },
      };

      const [cRes, bRes, colRes] = await Promise.all([
        Company.updateMany(staleFilter, { $set: { verificationStatus: "stale" } }),
        Business.updateMany(staleFilter, { $set: { verificationStatus: "stale" } }),
        College.updateMany(staleFilter, { $set: { verificationStatus: "stale" } }),
      ]);

      await getIntelligenceAnalyticsOverview(true);

      return {
        markedStale:
          cRes.modifiedCount + bRes.modifiedCount + colRes.modifiedCount,
      };
    },
    { connection: getBullMqConnection(), concurrency: 1 },
  );

  return worker;
}
