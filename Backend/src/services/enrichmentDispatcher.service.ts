import crypto from "node:crypto";
import type { Model } from "mongoose";
import { redis } from "../config/redis";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Company } from "../models/Company";
import { Contact } from "../models/Contact";
import {
  enqueueEntityEnrichmentPipeline,
  getEnrichmentQueueWaitingCount,
} from "../queues/enrichmentQueues";
import type { EntityType } from "../types/organisation.types";
import { evaluateEnrichmentEligibility } from "./enrichmentEligibility.service";
import {
  canSpendCredits,
  getAutomationConfig,
  recordDispatcherRun,
} from "./providerBudget.service";

const DISPATCHER_LOCK_KEY = "lock:enrichment:dispatcher";

export interface DispatchTickResult {
  ran: boolean;
  reason?: string;
  queuedCount: number;
  skippedCount: number;
  waitingCount: number;
  budgetRemainingDaily: number;
}

const ENTITY_MODELS: Array<{ entityType: EntityType; model: Model<any> }> = [
  { entityType: "company", model: Company },
  { entityType: "business", model: Business },
  { entityType: "college", model: College },
];

async function claimEntityLease(
  model: Model<any>,
  id: string,
  now: Date,
  leaseUntil: Date,
): Promise<{ claimed: boolean; generation: number }> {
  const updated = await model
    .findOneAndUpdate(
      {
        _id: id,
        crmStage: { $ne: "suppressed" },
        $or: [
          { enrichmentLeaseUntil: { $exists: false } },
          { enrichmentLeaseUntil: null },
          { enrichmentLeaseUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          enrichmentOutcome: "in_progress",
          enrichmentLeaseUntil: leaseUntil,
          lastEnrichedAt: now,
        },
        $inc: { enrichmentGeneration: 1 },
      },
      { new: true, projection: { enrichmentGeneration: 1 } },
    )
    .lean();

  if (!updated) return { claimed: false, generation: 1 };
  return {
    claimed: true,
    generation: Number((updated as { enrichmentGeneration?: number }).enrichmentGeneration || 1),
  };
}

async function releaseEntityLease(
  model: Model<any>,
  id: string,
  generation: number,
  fallbackOutcome: string,
): Promise<void> {
  await model
    .updateOne(
      { _id: id, enrichmentGeneration: generation },
      {
        $set: { enrichmentOutcome: fallbackOutcome },
        $unset: { enrichmentLeaseUntil: "" },
      },
    )
    .catch(() => undefined);
}

export async function runEnrichmentDispatcherTick(): Promise<DispatchTickResult> {
  const config = await getAutomationConfig();
  if (!config.automationEnabled) {
    return {
      ran: false,
      reason: "automation_disabled",
      queuedCount: 0,
      skippedCount: 0,
      waitingCount: 0,
      budgetRemainingDaily: config.dailyCreditBudget,
    };
  }

  const budgetCheck = await canSpendCredits(2);
  if (!budgetCheck.allowed) {
    return {
      ran: false,
      reason: budgetCheck.reason,
      queuedCount: 0,
      skippedCount: 0,
      waitingCount: await getEnrichmentQueueWaitingCount(),
      budgetRemainingDaily: budgetCheck.snapshot.remainingDaily,
    };
  }

  const waitingCount = await getEnrichmentQueueWaitingCount();
  const availableQueueCapacity = Math.max(
    0,
    ENRICHMENT_CONFIG.maxWaitingJobs - waitingCount,
  );
  if (availableQueueCapacity === 0) {
    return {
      ran: false,
      reason: "queue_capacity_full",
      queuedCount: 0,
      skippedCount: 0,
      waitingCount,
      budgetRemainingDaily: budgetCheck.snapshot.remainingDaily,
    };
  }

  const lockToken = crypto.randomUUID();
  if (redis.status === "ready") {
    const acquired = await redis.set(
      DISPATCHER_LOCK_KEY,
      lockToken,
      "PX",
      25_000,
      "NX",
    );
    if (!acquired) {
      return {
        ran: false,
        reason: "lock_held",
        queuedCount: 0,
        skippedCount: 0,
        waitingCount,
        budgetRemainingDaily: budgetCheck.snapshot.remainingDaily,
      };
    }
  }

  let queuedCount = 0;
  let skippedCount = 0;

  try {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + ENRICHMENT_CONFIG.leaseDurationMs);
    const maxBudgetCap = Math.max(1, Math.floor(budgetCheck.snapshot.remainingDaily / 2));
    const tickLimit = Math.min(
      config.dispatcherBatchSize,
      availableQueueCapacity,
      maxBudgetCap,
    );

    const staleCutoff = new Date(
      now.getTime() - ENRICHMENT_CONFIG.staleAfterDays * 24 * 60 * 60 * 1000,
    );
    const noContactCooldownCutoff = new Date(
      now.getTime() - ENRICHMENT_CONFIG.noContactCooldownDays * 24 * 60 * 60 * 1000,
    );

    const priorityQueries: Array<Record<string, unknown>> = [
      // Priority 1 & 2: New & never-enriched records
      {
        $or: [
          { enrichmentOutcome: { $in: ["pending", null] } },
          { enrichmentOutcome: { $exists: false } },
        ],
      },
      // Priority 3 & 4: Website found, contacts incomplete
      { enrichmentOutcome: "completed_website_only" },
      // Priority 5: Failed eligible for retry (capped at 5 attempts)
      {
        enrichmentOutcome: { $in: ["failed_provider", "failed_extraction"] },
        $or: [
          { enrichmentAttemptCount: { $lt: 5 } },
          { enrichmentAttemptCount: { $exists: false } },
        ],
      },
      // Recover attempts whose worker died after claiming the entity lease.
      {
        enrichmentOutcome: "in_progress",
        lastEnrichedAt: {
          $lte: new Date(now.getTime() - ENRICHMENT_CONFIG.leaseDurationMs),
        },
      },
      // Priority 6: Stale records & expired no-contact cooldowns
      {
        $or: [
          {
            enrichmentOutcome: "completed_with_contacts",
            lastEnrichedAt: { $lt: staleCutoff },
          },
          {
            enrichmentOutcome: "completed_no_contacts",
            lastEnrichedAt: { $lt: noContactCooldownCutoff },
          },
        ],
      },
    ];

    const enabledModels = ENTITY_MODELS.filter(({ entityType }) => {
      if (entityType === "business" && config.businessEnrichmentEnabled === false) {
        return false;
      }
      if (entityType === "college" && config.collegeEnrichmentEnabled === false) {
        return false;
      }
      return true;
    });

    for (const pQuery of priorityQueries) {
      if (queuedCount >= tickLimit || enabledModels.length === 0) break;
      const perEntityCap = Math.max(
        1,
        Math.ceil((tickLimit - queuedCount) / enabledModels.length),
      );

      for (const { entityType, model } of enabledModels) {
        if (queuedCount >= tickLimit) break;
        let entityQueued = 0;

        const remaining = Math.min(perEntityCap, tickLimit - queuedCount);
        const candidates = await model
          .find({
            ...pQuery,
            crmStage: { $ne: "suppressed" },
            $and: [
              {
                $or: [
                  { nextEligibleAt: { $exists: false } },
                  { nextEligibleAt: null },
                  { nextEligibleAt: { $lte: now } },
                ],
              },
              {
                $or: [
                  { enrichmentLeaseUntil: { $exists: false } },
                  { enrichmentLeaseUntil: null },
                  { enrichmentLeaseUntil: { $lte: now } },
                ],
              },
            ],
          })
          .sort({ discoveredAt: -1 })
          .limit(remaining * 2)
          .select(
            "_id crmStage websiteStatus website enrichmentOutcome lastEnrichedAt",
          )
          .lean();

        if (candidates.length === 0) continue;

        const ids = candidates.map((d) => d._id);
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
          if (queuedCount >= tickLimit || entityQueued >= perEntityCap) break;
          const idStr = String(doc._id);
          const previousOutcome = doc.enrichmentOutcome || "pending";

          const eligibility = evaluateEnrichmentEligibility(
            {
              ...doc,
              hasContacts: contactedIds.has(idStr),
            },
            { nowMs: now.getTime() },
          );

          if (!eligibility.eligible) {
            skippedCount += 1;
            continue;
          }

          const claim = await claimEntityLease(model, idStr, now, leaseUntil);
          if (!claim.claimed) {
            skippedCount += 1;
            continue;
          }

          let enq: { queued: boolean; jobId?: string; reason?: string };
          try {
            enq = await enqueueEntityEnrichmentPipeline(entityType, idStr, {
              startAtStage: eligibility.targetStage,
              generation: claim.generation,
            });
          } catch (err) {
            await releaseEntityLease(model, idStr, claim.generation, previousOutcome);
            throw err;
          }

          if (enq.queued) {
            queuedCount += 1;
            entityQueued += 1;
          } else {
            await releaseEntityLease(model, idStr, claim.generation, previousOutcome);
            skippedCount += 1;
          }
        }
      }
    }

    await recordDispatcherRun(queuedCount);

    return {
      ran: true,
      queuedCount,
      skippedCount,
      waitingCount: waitingCount + queuedCount,
      budgetRemainingDaily: Math.max(
        0,
        budgetCheck.snapshot.remainingDaily - queuedCount * 2,
      ),
    };
  } finally {
    if (redis.status === "ready") {
      const current = await redis.get(DISPATCHER_LOCK_KEY).catch(() => null);
      if (current === lockToken) {
        await redis.del(DISPATCHER_LOCK_KEY).catch(() => undefined);
      }
    }
  }
}

export async function getAutomationBacklogSummary() {
  const countsByModel = await Promise.all(
    ENTITY_MODELS.map(async ({ entityType, model }) => {
      const [
        total,
        neverEnriched,
        inProgress,
        completedWithContacts,
        completedWebsiteOnly,
        completedNoContacts,
        failed,
        websiteDiscovered,
      ] = await Promise.all([
        model.countDocuments({ crmStage: { $ne: "suppressed" } }),
        model.countDocuments({
          crmStage: { $ne: "suppressed" },
          $or: [
            { lastEnrichedAt: { $exists: false } },
            { lastEnrichedAt: null },
            { enrichmentOutcome: { $in: ["pending", null] } },
          ],
        }),
        model.countDocuments({ enrichmentOutcome: "in_progress" }),
        model.countDocuments({ enrichmentOutcome: "completed_with_contacts" }),
        model.countDocuments({ enrichmentOutcome: "completed_website_only" }),
        model.countDocuments({ enrichmentOutcome: "completed_no_contacts" }),
        model.countDocuments({
          enrichmentOutcome: { $in: ["failed_provider", "failed_extraction"] },
        }),
        model.countDocuments({ websiteStatus: "website_found" }),
      ]);

      return {
        entityType,
        total,
        neverEnriched,
        inProgress,
        completedWithContacts,
        completedWebsiteOnly,
        completedNoContacts,
        failed,
        websiteDiscovered,
      };
    }),
  );

  const verifiedContacts = await Contact.countDocuments({
    enrichmentStatus: "verified",
  });

  const totals = countsByModel.reduce(
    (acc, item) => ({
      total: acc.total + item.total,
      neverEnriched: acc.neverEnriched + item.neverEnriched,
      inProgress: acc.inProgress + item.inProgress,
      completedWithContacts:
        acc.completedWithContacts + item.completedWithContacts,
      completedWebsiteOnly: acc.completedWebsiteOnly + item.completedWebsiteOnly,
      completedNoContacts: acc.completedNoContacts + item.completedNoContacts,
      failed: acc.failed + item.failed,
      websiteDiscovered: acc.websiteDiscovered + item.websiteDiscovered,
    }),
    {
      total: 0,
      neverEnriched: 0,
      inProgress: 0,
      completedWithContacts: 0,
      completedWebsiteOnly: 0,
      completedNoContacts: 0,
      failed: 0,
      websiteDiscovered: 0,
    },
  );

  const completedTotal =
    totals.completedWithContacts +
    totals.completedWebsiteOnly +
    totals.completedNoContacts;
  const totalEligible =
    totals.neverEnriched + totals.completedWebsiteOnly + totals.failed;
  const progressPct =
    totals.total > 0 ? Math.round((completedTotal / totals.total) * 100) : 0;

  return {
    ...totals,
    completedTotal,
    totalEligible,
    verifiedContacts,
    progressPct,
    byEntity: countsByModel,
  };
}
