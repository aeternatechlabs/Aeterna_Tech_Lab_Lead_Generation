import { Worker, type Job } from "bullmq";
import { findIndiaStateConfig } from "../constants/sources.constants";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { Company } from "../models/Company";
import { Source } from "../models/Source";
import { StateSyncStatus } from "../models/StateSyncStatus";
import { SyncJob } from "../models/SyncJob";
import {
  fetchDataGovMcaPage,
  mapDataGovRecordToCompanyInput,
} from "../integrations/dataGovMca.client";
import { upsertCompanyRecord } from "../services/deduplication.service";
import { evaluateEnrichmentEligibility } from "../services/enrichmentEligibility.service";
import { persistDataGovMcaMetadata } from "../services/sourceFreshness.service";
import { incrementRateWindow } from "../utils/redisCache";
import { getBullMqConnection } from "../queues/bullmqConnection";
import { enqueueEntityEnrichmentPipeline } from "../queues/enrichmentQueues";
import {
  enqueueAllIndiaCompanySync,
  type CompanySyncJobPayload,
} from "../queues/companySync.queue";
import { QUEUE_NAMES } from "../queues/queueNames";

async function processCompanySyncJob(job: Job<CompanySyncJobPayload>) {
  const startedAt = new Date();
  const {
    sourceCode,
    triggerType,
    triggeredBy,
    stateCode,
    limit = 50,
    maxPages = 2,
    startOffset,
  } = job.data;

  const sourceDoc = await Source.findOne({ code: sourceCode });
  if (sourceDoc && !sourceDoc.isEnabled) {
    return { skipped: true, reason: `Source ${sourceCode} is paused.` };
  }

  if (stateCode === "ALL_INDIA") {
    return enqueueAllIndiaCompanySync({
      triggerType,
      triggeredBy,
      limitPerState: limit,
      maxPagesPerState: 1,
    });
  }

  const stateCfg = stateCode ? findIndiaStateConfig(stateCode) : undefined;
  const effectiveFilter = stateCfg?.apiFilterValue || stateCode?.trim().toLowerCase();
  const stateKey = stateCfg?.code || effectiveFilter || "ALL";

  let initialOffset: number = startOffset ?? 0;
  if (startOffset === undefined) {
    const existingStateStatus = await StateSyncStatus.findOne({
      sourceCode,
      stateCode: stateKey,
    })
      .select("lastOffset")
      .lean();

    if (existingStateStatus?.lastOffset !== undefined) {
      initialOffset = existingStateStatus.lastOffset;
    } else {
      const lastCompleted = await SyncJob.findOne({
        sourceCode,
        status: "completed",
        "cursorState.lastSyncedId": effectiveFilter || "ALL",
      })
        .sort({ finishedAt: -1 })
        .select("cursorState")
        .lean();
      initialOffset = lastCompleted?.cursorState?.offset ?? 0;
    }
  }

  if (effectiveFilter) {
    await StateSyncStatus.findOneAndUpdate(
      { sourceCode, stateCode: stateKey },
      {
        $set: {
          displayName: stateCfg?.displayName || effectiveFilter,
          apiFilterValue: effectiveFilter,
          status: "running",
          lastAttemptedAt: startedAt,
          lastError: undefined,
        },
      },
      { upsert: true },
    );
  }

  const syncLog = await SyncJob.create({
    sourceCode,
    queueName: QUEUE_NAMES.COMPANY_SYNC,
    bullJobId: String(job.id ?? ""),
    triggerType,
    triggeredBy,
    status: "running",
    startedAt,
    counts: { fetched: 0, added: 0, updated: 0, skipped: 0, failed: 0 },
    cursorState: {
      offset: initialOffset,
      lastSyncedId: effectiveFilter || "ALL",
    },
  });

  await Source.updateOne(
    { code: sourceCode },
    {
      $set: {
        lastAttemptedSyncAt: startedAt,
        lastCheckedAt: startedAt,
        lastSyncStatus: "running",
      },
    },
  );

  let offset = initialOffset;
  let fetched = 0;
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let autoEnriched = 0;
  let lastHttpStatus: number | undefined;
  let lastApiMessage: string | undefined;
  let totalAvailable = 0;

  try {
    const maxRpm = sourceDoc?.rateLimitConfig?.requestsPerMinute || 30;

    for (let page = 0; page < maxPages; page++) {
      const rate = await incrementRateWindow(
        `ratelimit:${sourceCode}:min`,
        60,
      );
      if (rate.count > maxRpm) {
        throw new Error(
          `Rate limit reached for ${sourceCode} (${rate.count}/${maxRpm} rpm). Retrying via BullMQ backoff.`,
        );
      }

      const pageRes = await fetchDataGovMcaPage({
        limit,
        offset,
        stateCode: effectiveFilter,
      });

      if (page === 0 && sourceCode === "data_gov_mca" && pageRes.metadata) {
        const prevUpdatedMs = sourceDoc?.sourceUpdatedAt
          ? new Date(sourceDoc.sourceUpdatedAt).getTime()
          : 0;
        const nextUpdatedMs = pageRes.metadata.sourceUpdatedAt
          ? new Date(pageRes.metadata.sourceUpdatedAt).getTime()
          : 0;
        await persistDataGovMcaMetadata(pageRes.metadata, new Date());
        if (
          triggerType === "scheduled" &&
          initialOffset === 0 &&
          prevUpdatedMs > 0 &&
          nextUpdatedMs > 0 &&
          prevUpdatedMs === nextUpdatedMs &&
          (sourceDoc?.totalRecordsImported ?? 0) > 0
        ) {
          lastHttpStatus = pageRes.httpStatus;
          lastApiMessage = "Dataset updated_date unchanged — skipped full re-scan.";
          break;
        }
      }

      lastHttpStatus = pageRes.httpStatus;
      lastApiMessage = pageRes.message;
      if (pageRes.total > totalAvailable) {
        totalAvailable = pageRes.total;
      }

      if (pageRes.records.length === 0) break;
      fetched += pageRes.records.length;

      for (const raw of pageRes.records) {
        const mapped = mapDataGovRecordToCompanyInput(raw);
        if (!mapped) {
          failed += 1;
          continue;
        }
        // Verify returned record's CompanyStateCode matches requested state filter
        if (
          effectiveFilter &&
          mapped.state &&
          mapped.state.trim().toLowerCase() !== effectiveFilter
        ) {
          failed += 1;
          continue;
        }

        try {
          const res = await upsertCompanyRecord(mapped);
          if (res.action === "added") added += 1;
          else if (res.action === "updated") updated += 1;
          else skipped += 1;

          // Automatically enqueue enrichment for newly added/changed active companies
          if (
            (res.action === "added" || res.action === "updated") &&
            autoEnriched < ENRICHMENT_CONFIG.maxAutoPerSync &&
            (!mapped.companyStatus ||
              mapped.companyStatus.toLowerCase().includes("active"))
          ) {
            const doc = await Company.findById(res.entityId)
              .select("crmStage websiteStatus website enrichmentOutcome lastEnrichedAt")
              .lean();
            if (doc && evaluateEnrichmentEligibility(doc).eligible) {
              const queued = await enqueueEntityEnrichmentPipeline(
                "company",
                String(res.entityId),
              );
              if (queued.queued) autoEnriched += 1;
            }
          }
        } catch {
          failed += 1;
        }
      }

      offset += pageRes.records.length;

      // Persist partial page progress immediately so timeouts never lose cursor
      if (effectiveFilter) {
        await StateSyncStatus.updateOne(
          { sourceCode, stateCode: stateKey },
          {
            $set: {
              httpStatus: lastHttpStatus,
              apiMessage: lastApiMessage,
              totalAvailable,
              lastOffset: offset,
            },
            $inc: {
              recordsReturned: pageRes.records.length,
            },
          },
        );
      }

      await job.updateProgress(Math.round(((page + 1) / maxPages) * 100));
      if (pageRes.records.length < limit) break;
    }

    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const finalStatus =
      failed > 0 && added + updated === 0 ? "partial" : "completed";

    syncLog.status = finalStatus;
    syncLog.finishedAt = finishedAt;
    syncLog.durationMs = durationMs;
    syncLog.counts = { fetched, added, updated, skipped, failed };
    syncLog.cursorState = { offset, lastSyncedId: effectiveFilter || "ALL" };
    await syncLog.save();

    if (effectiveFilter) {
      const stateStatus =
        fetched === 0 && totalAvailable === 0 ? "no_data" : finalStatus;
      await StateSyncStatus.updateOne(
        { sourceCode, stateCode: stateKey },
        {
          $set: {
            status: stateStatus,
            httpStatus: lastHttpStatus,
            apiMessage: lastApiMessage,
            totalAvailable,
            lastOffset: offset,
            durationMs,
            ...(stateStatus !== "no_data" ? { lastSuccessAt: finishedAt } : {}),
            lastError: undefined,
          },
          $inc: {
            recordsImported: added,
            recordsUpdated: updated,
            recordsSkipped: skipped,
            recordsFailed: failed,
          },
        },
      );
    }

    await Source.updateOne(
      { code: sourceCode },
      {
        $set: {
          lastSuccessfulSyncAt: finishedAt,
          lastCheckedAt: finishedAt,
          lastSyncStatus: "completed",
          lastSyncRecordCount: fetched,
          lastSyncDurationMs: durationMs,
          lastError: undefined,
          consecutiveFailures: 0,
        },
        $inc: { totalRecordsImported: added },
      },
    );

    return {
      state: effectiveFilter || "ALL",
      fetched,
      added,
      updated,
      skipped,
      failed,
      nextOffset: offset,
    };
  } catch (error) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const message = error instanceof Error ? error.message : "Unknown sync error";

    syncLog.status = "failed";
    syncLog.finishedAt = finishedAt;
    syncLog.durationMs = durationMs;
    syncLog.counts = { fetched, added, updated, skipped, failed };
    syncLog.errorSummary = message;
    syncLog.cursorState = { offset, lastSyncedId: effectiveFilter || "ALL" };
    await syncLog.save();

    if (effectiveFilter) {
      await StateSyncStatus.updateOne(
        { sourceCode, stateCode: stateKey },
        {
          $set: {
            status: "failed",
            httpStatus: lastHttpStatus,
            apiMessage: lastApiMessage,
            totalAvailable,
            lastOffset: offset,
            durationMs,
            lastError: message,
          },
          $inc: {
            recordsImported: added,
            recordsUpdated: updated,
            recordsSkipped: skipped,
            recordsFailed: failed,
          },
        },
      );
    }

    await Source.updateOne(
      { code: sourceCode },
      {
        $set: {
          lastError: message,
          lastSyncStatus: "failed",
          lastSyncDurationMs: durationMs,
          lastCheckedAt: finishedAt,
        },
        $inc: { consecutiveFailures: 1 },
      },
    );

    throw error;
  }
}

export function startCompanySyncWorker() {
  const worker = new Worker<CompanySyncJobPayload>(
    QUEUE_NAMES.COMPANY_SYNC,
    processCompanySyncJob,
    {
      connection: getBullMqConnection(),
      concurrency: 2,
    },
  );

  worker.on("completed", (job, result) => {
    console.log(`[company-sync] Job ${job.id} completed:`, result);
  });

  worker.on("failed", (job, err) => {
    console.error(`[company-sync] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
