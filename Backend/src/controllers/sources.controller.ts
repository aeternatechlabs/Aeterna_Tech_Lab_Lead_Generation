import type { Request, Response } from "express";
import { Source } from "../models/Source";
import { SyncJob } from "../models/SyncJob";
import { AuditLog } from "../models/AuditLog";
import { ApiError } from "../utils/ApiError";
import {
  ensureDefaultSourcesSeeded,
  resolveSourceConfigStatus,
} from "../services/sourceSeed.service";
import { findIndiaStateConfig } from "../constants/sources.constants";
import {
  ALL_GOOGLE_SHEET_SECTIONS,
  getGoogleSheetsSyncConfig,
  syncAllSectionsToGoogleSheet,
  type GoogleSheetSection,
} from "../services/googleSheetsSync.service";
import {
  companySyncQueue,
  enqueueAllIndiaCompanySync,
  enqueueCompanySyncJob,
} from "../queues/companySync.queue";
import { redis } from "../config/redis";
import {
  collegeSyncQueue,
  gstBusinessSyncQueue,
  localBusinessQueue,
} from "../queues/ingestionQueues";
import { deduplicationAnalyticsQueue } from "../queues/analyticsQueue";
import {
  mapCsvRowToBusinessInput,
  mapCsvRowToCollegeInput,
  mapCsvRowToCompanyInput,
  parseCsvRows,
} from "../integrations/csvImport.connector";
import {
  upsertBusinessRecord,
  upsertCollegeRecord,
  upsertCompanyRecord,
} from "../services/deduplication.service";
import {
  getSourceFreshnessSnapshot,
  refreshDataGovMcaSourceMetadata,
} from "../services/sourceFreshness.service";
import { enqueueEntityEnrichmentPipeline } from "../queues/enrichmentQueues";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";

export const listSources = async (_req: Request, res: Response) => {
  await ensureDefaultSourcesSeeded();
  const sources = await Source.find().sort({ category: 1, name: 1 }).lean();
  res.status(200).json({
    success: true,
    count: sources.length,
    data: { sources },
  });
};

export const toggleSourceStatus = async (req: Request, res: Response) => {
  const code = String(req.params.code || "").trim();
  const source = await Source.findOne({ code });
  if (!source) {
    throw new ApiError(404, `Source "${code}" not found.`, "SOURCE_NOT_FOUND");
  }

  source.isEnabled = !source.isEnabled;
  await source.save();

  await AuditLog.create({
    actorId: req.admin?.id,
    action: source.isEnabled ? "SOURCE_RESUMED" : "SOURCE_PAUSED",
    targetType: "source",
    targetId: source.code,
    details: { isEnabled: source.isEnabled },
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Source ${source.code} ${source.isEnabled ? "resumed" : "paused"}.`,
    data: { source },
  });
};

export const triggerSourceSync = async (req: Request, res: Response) => {
  const code = String(req.params.code || "").trim();
  const source = await Source.findOne({ code });
  if (!source) {
    throw new ApiError(404, `Source "${code}" not found.`, "SOURCE_NOT_FOUND");
  }
  if (!source.isEnabled) {
    throw new ApiError(
      400,
      `Source "${code}" is currently paused. Resume it before syncing.`,
      "SOURCE_PAUSED",
    );
  }

  if (source.category === "enrichment") {
    throw new ApiError(
      400,
      `Source "${code}" is an enrichment provider used by the automated contact/website pipeline, not an independent bulk-ingestion source.`,
      "ENRICHMENT_PROVIDER_ONLY",
    );
  }

  const configStatus = resolveSourceConfigStatus(code);
  if (configStatus === "storage_restricted") {
    throw new ApiError(
      400,
      `Source "${code}" is not permitted as a persistent CRM bulk-import feed under its current data-use restrictions.`,
      "STORAGE_RESTRICTED",
    );
  }
  if (configStatus === "single_lookup_only") {
    throw new ApiError(
      400,
      `Source "${code}" supports individual record verification only, not bulk discovery.`,
      "SINGLE_LOOKUP_ONLY",
    );
  }
  if (configStatus === "integration_pending") {
    throw new ApiError(
      400,
      `Source "${code}" has no implemented ingestion adapter yet. Credentials alone do not enable synchronization.`,
      "INTEGRATION_PENDING",
    );
  }
  if (configStatus === "credentials_required") {
    throw new ApiError(
      400,
      `Source "${code}" requires API credentials in Backend/.env before automated sync can run.`,
      "CREDENTIALS_REQUIRED",
    );
  }
  if (configStatus === "permission_required") {
    throw new ApiError(
      403,
      `Source "${code}" requires an approved API or data-access agreement before automated sync can run.`,
      "PERMISSION_REQUIRED",
    );
  }
  if (configStatus === "manual_csv_only") {
    throw new ApiError(
      400,
      `Source "${code}" currently supports permitted dataset/CSV import, not automated API synchronization.`,
      "MANUAL_CSV_ONLY",
    );
  }
  if (configStatus === "mock_dev_only" && process.env.USE_MOCK_CONNECTORS !== "true") {
    throw new ApiError(
      400,
      `Source "${code}" is configured only for development fixtures, not live data.`,
      "MOCK_CONNECTOR_ONLY",
    );
  }
  if (["gst_portal", "gst_sp", "udyam"].includes(code)) {
    throw new ApiError(
      400,
      `Source "${code}" does not currently expose a supported bulk business-discovery API. GST taxpayer verification is a single-GSTIN lookup and cannot be used as a bulk directory feed.`,
      "BULK_SYNC_NOT_SUPPORTED",
    );
  }
  if (code === "google_places") {
    throw new ApiError(
      400,
      "Google Places content is not enabled as a CRM bulk-import source because Google Maps Platform terms restrict copying and storing Places content outside permitted use. Use an appropriately licensed business-data provider instead.",
      "PLACES_STORAGE_RESTRICTED",
    );
  }

  const { stateCode, limit, maxPages, startOffset } = (req.body || {}) as {
    stateCode?: string;
    limit?: number;
    maxPages?: number;
    startOffset?: number;
  };

  let queuedJobId = "";
  let message = `Synchronization job queued for ${code}.`;
  if (code === "data_gov_mca") {
    if (!process.env.DATA_GOV_API_KEY?.trim()) {
      throw new ApiError(
        400,
        "DATA_GOV_API_KEY is empty in Backend/.env. Add your data.gov.in API key and restart Backend.",
        "MISSING_API_KEY",
      );
    }
    if (!stateCode || stateCode === "ALL_INDIA") {
      const fanout = await enqueueAllIndiaCompanySync({
        triggerType: "manual",
        triggeredBy: req.admin?.id,
        limitPerState: Math.min(Number(limit || 50), 100),
        maxPagesPerState: Math.min(Number(maxPages || 1), 5),
      });
      queuedJobId = fanout.firstJobId;
      message = `All-India sync queued across ${fanout.queuedStates} Indian states/UTs.`;
    } else {
      const cfg = findIndiaStateConfig(stateCode);
      const resolvedState = cfg?.apiFilterValue || stateCode.trim().toLowerCase();
      const job = await enqueueCompanySyncJob({
        sourceCode: "data_gov_mca",
        triggerType: "manual",
        triggeredBy: req.admin?.id,
        stateCode: resolvedState,
        limit: Math.min(Number(limit || 50), 100),
        maxPages: Math.min(Number(maxPages || 2), 10),
        ...(startOffset !== undefined ? { startOffset: Number(startOffset) } : {}),
      });
      queuedJobId = String(job.id || "");
      message = `Sync queued for ${cfg?.displayName || resolvedState}.`;
    }
  } else if (code === "csv_import") {
    throw new ApiError(
      400,
      "Use the 'Import Permitted CSV' button to upload CSV datasets.",
      "MANUAL_CSV_ONLY",
    );
  } else if (code === "tavily") {
    if (!process.env.TAVILY_API_KEY?.trim()) {
      throw new ApiError(
        400,
        "TAVILY_API_KEY is missing in Backend/.env.",
        "MISSING_API_KEY",
      );
    }
    const job = await deduplicationAnalyticsQueue.add("manual-enrichment-batch", {
      task: "batch-enrich-unverified",
      batchLimit: 10,
    });
    queuedJobId = String(job.id || "");
  } else if (["aishe", "ugc", "aicte", "nirf"].includes(code)) {
    const job = await collegeSyncQueue.add("manual-college-sync", {
      sourceCode: code,
      triggerType: "manual",
      triggeredBy: req.admin?.id,
      stateCode,
    });
    queuedJobId = String(job.id || "");
  } else if (code === "gst_sp" || code === "udyam") {
    const job = await gstBusinessSyncQueue.add("manual-gst-sync", {
      sourceCode: code,
      triggerType: "manual",
      triggeredBy: req.admin?.id,
      stateCode,
    });
    queuedJobId = String(job.id || "");
  } else {
    const job = await localBusinessQueue.add("manual-local-discovery", {
      sourceCode: code,
      triggerType: "manual",
      triggeredBy: req.admin?.id,
      stateCode,
    });
    queuedJobId = String(job.id || "");
  }

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "MANUAL_SYNC_TRIGGERED",
    targetType: "source",
    targetId: code,
    details: { queuedJobId, stateCode },
    ipAddress: req.ip,
  });

  res.status(202).json({
    success: true,
    message,
    data: { queuedJobId, sourceCode: code },
  });
};

export const importCsvDataset = async (req: Request, res: Response) => {
  const { entityType, source, csvText } = (req.body || {}) as {
    entityType?: "company" | "business" | "college";
    source?: string;
    csvText?: string;
  };

  if (
    !entityType ||
    !["company", "business", "college"].includes(entityType) ||
    typeof csvText !== "string" ||
    !csvText.trim()
  ) {
    throw new ApiError(
      400,
      "Provide valid entityType (company | business | college) and non-empty csvText.",
      "INVALID_CSV_IMPORT",
    );
  }

  const startedAt = new Date();
  const sourceCode = (source || "csv_import").trim();
  const rows = parseCsvRows(csvText);

  let added = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i++) {
    try {
      if (entityType === "college") {
        const mapped = mapCsvRowToCollegeInput(rows[i], sourceCode, i);
        if (!mapped) {
          failed += 1;
          continue;
        }
        const out = await upsertCollegeRecord(mapped);
        if (out.action === "added") added += 1;
        else if (out.action === "updated") updated += 1;
        else skipped += 1;
        if (
          (out.action === "added" || out.action === "updated") &&
          added + updated <= ENRICHMENT_CONFIG.maxAutoPerSync
        ) {
          void enqueueEntityEnrichmentPipeline("college", String(out.entityId)).catch(
            () => undefined,
          );
        }
      } else if (entityType === "business") {
        const mapped = mapCsvRowToBusinessInput(rows[i], sourceCode, i);
        if (!mapped) {
          failed += 1;
          continue;
        }
        const out = await upsertBusinessRecord(mapped);
        if (out.action === "added") added += 1;
        else if (out.action === "updated") updated += 1;
        else skipped += 1;
        if (
          (out.action === "added" || out.action === "updated") &&
          added + updated <= ENRICHMENT_CONFIG.maxAutoPerSync
        ) {
          void enqueueEntityEnrichmentPipeline("business", String(out.entityId)).catch(
            () => undefined,
          );
        }
      } else {
        const mapped = mapCsvRowToCompanyInput(rows[i], sourceCode, i);
        if (!mapped) {
          failed += 1;
          continue;
        }
        const out = await upsertCompanyRecord(mapped);
        if (out.action === "added") added += 1;
        else if (out.action === "updated") updated += 1;
        else skipped += 1;
        if (
          (out.action === "added" || out.action === "updated") &&
          added + updated <= ENRICHMENT_CONFIG.maxAutoPerSync
        ) {
          void enqueueEntityEnrichmentPipeline("company", String(out.entityId)).catch(
            () => undefined,
          );
        }
      }
    } catch {
      failed += 1;
    }
  }

  const finishedAt = new Date();
  const syncJob = await SyncJob.create({
    sourceCode,
    queueName: "manual-csv-import",
    triggerType: "manual",
    triggeredBy: req.admin?.id,
    status: failed > 0 && added + updated === 0 ? "partial" : "completed",
    startedAt,
    finishedAt,
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    counts: { fetched: rows.length, added, updated, skipped, failed },
  });

  await Source.updateOne(
    { code: sourceCode },
    {
      $set: { lastSuccessfulSyncAt: finishedAt },
      $inc: { totalRecordsImported: added },
    },
  );

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "CSV_DATASET_IMPORTED",
    targetType: entityType,
    targetId: sourceCode,
    details: { fetched: rows.length, added, updated, skipped, failed },
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Imported ${rows.length} CSV rows (${added} added, ${updated} updated, ${skipped} skipped, ${failed} failed).`,
    data: { syncJob },
  });
};

export const getSourceFreshness = async (req: Request, res: Response) => {
  const code = String(req.params.code || "data_gov_mca").trim();
  await ensureDefaultSourcesSeeded();
  const freshness = await getSourceFreshnessSnapshot(code);
  if (!freshness) {
    throw new ApiError(404, `Source "${code}" not found.`, "SOURCE_NOT_FOUND");
  }
  res.status(200).json({ success: true, data: { freshness } });
};

export const refreshSourceMetadata = async (req: Request, res: Response) => {
  const code = String(req.params.code || "data_gov_mca").trim();
  await ensureDefaultSourcesSeeded();
  if (code !== "data_gov_mca") {
    const freshness = await getSourceFreshnessSnapshot(code);
    if (!freshness) {
      throw new ApiError(404, `Source "${code}" not found.`, "SOURCE_NOT_FOUND");
    }
    res.status(200).json({
      success: true,
      message: `Metadata refresh is only applicable to data_gov_mca.`,
      data: { freshness },
    });
    return;
  }

  if (!process.env.DATA_GOV_API_KEY?.trim()) {
    throw new ApiError(
      400,
      "DATA_GOV_API_KEY is missing in Backend/.env.",
      "MISSING_API_KEY",
    );
  }

  await refreshDataGovMcaSourceMetadata();
  const freshness = await getSourceFreshnessSnapshot(code);
  res.status(200).json({
    success: true,
    message: "Source metadata refreshed from data.gov.in.",
    data: { freshness },
  });
};

const OSM_ROTATING_STATES = [
  "maharashtra",
  "karnataka",
  "delhi",
  "gujarat",
  "tamil nadu",
  "telangana",
];

export const triggerLiveRefresh = async (req: Request, res: Response) => {
  await ensureDefaultSourcesSeeded();

  const lock = await redis
    .set("live-refresh:cooldown", "1", "EX", 15, "NX")
    .catch(() => "OK");
  if (!lock) {
    res.status(200).json({
      success: true,
      data: {
        triggered: false,
        queued: [] as string[],
        reason: "Recent live refresh already in cooldown.",
      },
    });
    return;
  }

  const { stateCode } = (req.body || {}) as { stateCode?: string };
  const queued: string[] = [];

  const [companySource, osmSource, companyCounts, osmCounts] = await Promise.all([
    Source.findOne({ code: "data_gov_mca" }).lean(),
    Source.findOne({ code: "osm_extract" }).lean(),
    companySyncQueue.getJobCounts("waiting", "active"),
    localBusinessQueue.getJobCounts("waiting", "active"),
  ]);

  if (
    companySource?.isEnabled &&
    process.env.DATA_GOV_API_KEY?.trim() &&
    (companyCounts.waiting || 0) + (companyCounts.active || 0) === 0
  ) {
    await enqueueAllIndiaCompanySync({
      triggerType: "manual",
      triggeredBy: req.admin?.id,
      limitPerState: 25,
      maxPagesPerState: 1,
    });
    queued.push("data_gov_mca");
  }

  if (
    osmSource?.isEnabled &&
    (osmCounts.waiting || 0) + (osmCounts.active || 0) === 0
  ) {
    const resolvedState =
      stateCode && stateCode !== "all" && stateCode !== "ALL_INDIA"
        ? stateCode.trim().toLowerCase()
        : OSM_ROTATING_STATES[Math.floor(Date.now() / 120000) % OSM_ROTATING_STATES.length];
    await localBusinessQueue.add("manual-local-discovery", {
      sourceCode: "osm_extract",
      triggerType: "manual",
      triggeredBy: req.admin?.id,
      stateCode: resolvedState,
    });
    queued.push(`osm_extract:${resolvedState}`);
  }

  res.status(200).json({
    success: true,
    data: {
      triggered: queued.length > 0,
      queued,
      ...(queued.length === 0 ? { reason: "Sync already active or sources disabled." } : {}),
    },
  });
};

export const getGoogleSheetsStatus = async (_req: Request, res: Response) => {
  const cfg = getGoogleSheetsSyncConfig();
  res.status(200).json({
    success: true,
    data: {
      configured: cfg.configured,
      mode: cfg.mode,
      sections: ALL_GOOGLE_SHEET_SECTIONS,
    },
  });
};

export const triggerGoogleSheetsSync = async (req: Request, res: Response) => {
  const { fullRefresh, sections } = (req.body || {}) as {
    fullRefresh?: boolean;
    sections?: GoogleSheetSection[];
  };
  const result = await syncAllSectionsToGoogleSheet({
    fullRefresh: Boolean(fullRefresh),
    sections,
  });
  if (!result.configured) {
    throw new ApiError(
      400,
      "Google Sheets is not configured. Add GOOGLE_APPS_SCRIPT_WEBHOOK_URL or Service Account credentials to Backend/.env.",
      "GOOGLE_SHEETS_NOT_CONFIGURED",
    );
  }
  res.status(200).json({
    success: true,
    message: "Google Sheets section-by-section sync completed.",
    data: result,
  });
};
