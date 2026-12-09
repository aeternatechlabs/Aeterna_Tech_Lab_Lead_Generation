import { Worker, type Job } from "bullmq";
import { Source } from "../models/Source";
import { SyncJob } from "../models/SyncJob";
import {
  upsertBusinessRecord,
  upsertCollegeRecord,
  type UpsertResult,
} from "../services/deduplication.service";
import {
  getMockAisheColleges,
  getMockGstBusinesses,
  isMockConnectorsEnabled,
} from "../integrations/optionalMock.connector";
import { fetchOsmCityOrDistrict } from "../integrations/osm.connector";
import {
  isGooglePlacesApprovedAndConfigured,
  searchGooglePlacesText,
} from "../integrations/googlePlaces.client";
import { getBullMqConnection } from "../queues/bullmqConnection";
import { enqueueEntityEnrichmentPipeline } from "../queues/enrichmentQueues";
import type { IngestionJobPayload } from "../queues/ingestionQueues";
import { QUEUE_NAMES } from "../queues/queueNames";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import type { EntityType } from "../types/organisation.types";

async function executeSourceSync(
  job: Job<IngestionJobPayload>,
  queueName: string,
  entityType: EntityType,
  runner: () => Promise<UpsertResult[]>,
) {
  const startedAt = new Date();
  const { sourceCode, triggerType, triggeredBy } = job.data;

  const sourceDoc = await Source.findOne({ code: sourceCode });
  if (sourceDoc && !sourceDoc.isEnabled) {
    return { skipped: true, reason: `Source ${sourceCode} is paused.` };
  }

  const syncLog = await SyncJob.create({
    sourceCode,
    queueName,
    bullJobId: String(job.id ?? ""),
    triggerType,
    triggeredBy,
    status: "running",
    startedAt,
    counts: { fetched: 0, added: 0, updated: 0, skipped: 0, failed: 0 },
  });

  await Source.updateOne(
    { code: sourceCode },
    { $set: { lastAttemptedSyncAt: startedAt } },
  );

  try {
    const results = await runner();
    const added = results.filter((r) => r.action === "added").length;
    const updated = results.filter((r) => r.action === "updated").length;
    const skipped = results.filter((r) => r.action === "skipped").length;

    let autoEnriched = 0;
    for (const r of results) {
      if (autoEnriched >= ENRICHMENT_CONFIG.maxAutoPerSync) break;
      if (r.action === "added" || r.action === "updated") {
        const enq = await enqueueEntityEnrichmentPipeline(
          entityType,
          String(r.entityId),
        ).catch(() => ({ queued: false }));
        if (enq.queued) autoEnriched += 1;
      }
    }

    const finishedAt = new Date();
    syncLog.status = "completed";
    syncLog.finishedAt = finishedAt;
    syncLog.durationMs = finishedAt.getTime() - startedAt.getTime();
    syncLog.counts = {
      fetched: results.length,
      added,
      updated,
      skipped,
      failed: 0,
    };
    await syncLog.save();

    await Source.updateOne(
      { code: sourceCode },
      {
        $set: {
          lastSuccessfulSyncAt: finishedAt,
          lastError: undefined,
          consecutiveFailures: 0,
        },
        $inc: { totalRecordsImported: added },
      },
    );

    return { fetched: results.length, added, updated, skipped, autoEnriched };
  } catch (error) {
    const finishedAt = new Date();
    const message = error instanceof Error ? error.message : "Sync failed";

    syncLog.status = "failed";
    syncLog.finishedAt = finishedAt;
    syncLog.durationMs = finishedAt.getTime() - startedAt.getTime();
    syncLog.errorSummary = message;
    await syncLog.save();

    await Source.updateOne(
      { code: sourceCode },
      {
        $set: { lastError: message },
        $inc: { consecutiveFailures: 1 },
      },
    );
    throw error;
  }
}

export function startMultiSourceIngestionWorkers(): Worker[] {
  const connection = getBullMqConnection();

  const collegeWorker = new Worker<IngestionJobPayload>(
    QUEUE_NAMES.COLLEGE_SYNC,
    async (job) =>
      executeSourceSync(job, QUEUE_NAMES.COLLEGE_SYNC, "college", async () => {
        if (!isMockConnectorsEnabled()) {
          throw new Error(
            "AISHE has no open daily bulk API; use 'Import Permitted CSV' or set USE_MOCK_CONNECTORS=true for dev fixtures.",
          );
        }
        const items = getMockAisheColleges();
        return Promise.all(items.map((item) => upsertCollegeRecord(item)));
      }),
    { connection, concurrency: 2 },
  );

  const gstBusinessWorker = new Worker<IngestionJobPayload>(
    QUEUE_NAMES.GST_BUSINESS_SYNC,
    async (job) =>
      executeSourceSync(job, QUEUE_NAMES.GST_BUSINESS_SYNC, "business", async () => {
        if (!isMockConnectorsEnabled()) {
          throw new Error(
            "GST/MSME provider API credentials not configured. Enable USE_MOCK_CONNECTORS=true for dev fixtures or upload permitted CSV.",
          );
        }
        const items = getMockGstBusinesses();
        return Promise.all(items.map((item) => upsertBusinessRecord(item)));
      }),
    { connection, concurrency: 2 },
  );

  const localBusinessWorker = new Worker<IngestionJobPayload>(
    QUEUE_NAMES.LOCAL_BUSINESS_DISCOVERY,
    async (job) =>
      executeSourceSync(job, QUEUE_NAMES.LOCAL_BUSINESS_DISCOVERY, "business", async () => {
        const { sourceCode, stateCode } = job.data;
        if (sourceCode === "google_places") {
          if (!isGooglePlacesApprovedAndConfigured()) {
            throw new Error(
              "Google Places API requires GOOGLE_PLACES_APPROVED=true and GOOGLE_PLACES_API_KEY.",
            );
          }
          const queryCity = stateCode && stateCode !== "ALL_INDIA" ? stateCode : "Pune";
          const res = await searchGooglePlacesText({
            textQuery: `local businesses in ${queryCity}, India`,
            city: queryCity,
            maxResultCount: 10,
          });
          if (res.status !== "ok") {
            throw new Error(res.error || "Google Places search failed.");
          }
          return Promise.all(
            res.records.map((rec) =>
              upsertBusinessRecord({
                source: rec.sourceName,
                sourceRecordId: rec.sourceRecordId,
                rawPayload: rec.originalData as Record<string, unknown>,
                businessName: String(rec.normalizedData.name || "Local Business"),
                category: String(rec.normalizedData.category || "Local Business"),
                address: rec.normalizedData.address as string | undefined,
                city: rec.normalizedData.city as string | undefined,
                state: rec.normalizedData.state as string | undefined,
                pincode: rec.normalizedData.pincode as string | undefined,
                latitude: rec.normalizedData.latitude as number | undefined,
                longitude: rec.normalizedData.longitude as number | undefined,
                openingHours: rec.normalizedData.openingHours as string | undefined,
                website: rec.normalizedData.website as string | undefined,
                sourceUrl: rec.sourceUrl,
                license: rec.license,
                attribution: rec.attribution,
                sourceConfidence: rec.confidence,
              }),
            ),
          );
        }

        if (sourceCode === "osm_extract" && stateCode && stateCode !== "ALL_INDIA") {
          const osmRes = await fetchOsmCityOrDistrict({
            city: stateCode,
            limit: 50,
          });
          if (!osmRes.success) {
            throw new Error(osmRes.error || "OSM city query failed.");
          }
          const results: UpsertResult[] = [];
          for (const rec of osmRes.records) {
            if (rec.entityType === "college") {
              results.push(
                await upsertCollegeRecord({
                  source: rec.sourceName,
                  sourceRecordId: rec.sourceRecordId,
                  rawPayload: rec.originalData as unknown as Record<string, unknown>,
                  institutionName: String(rec.normalizedData.name || "Institution"),
                  institutionType: String(rec.normalizedData.institutionType || "College"),
                  address: rec.normalizedData.address as string | undefined,
                  city: rec.normalizedData.city as string | undefined,
                  district: rec.normalizedData.district as string | undefined,
                  state: rec.normalizedData.state as string | undefined,
                  pincode: rec.normalizedData.pincode as string | undefined,
                  latitude: rec.normalizedData.latitude as number | undefined,
                  longitude: rec.normalizedData.longitude as number | undefined,
                  website: rec.normalizedData.website as string | undefined,
                  sourceUrl: rec.sourceUrl,
                  license: rec.license,
                  attribution: rec.attribution,
                  sourceConfidence: rec.confidence,
                }),
              );
            } else {
              results.push(
                await upsertBusinessRecord({
                  source: rec.sourceName,
                  sourceRecordId: rec.sourceRecordId,
                  rawPayload: rec.originalData as unknown as Record<string, unknown>,
                  businessName: String(rec.normalizedData.name || "Local Business"),
                  category: String(rec.normalizedData.category || "Local Business"),
                  subCategory: rec.normalizedData.subCategory as string | undefined,
                  address: rec.normalizedData.address as string | undefined,
                  city: rec.normalizedData.city as string | undefined,
                  district: rec.normalizedData.district as string | undefined,
                  state: rec.normalizedData.state as string | undefined,
                  pincode: rec.normalizedData.pincode as string | undefined,
                  latitude: rec.normalizedData.latitude as number | undefined,
                  longitude: rec.normalizedData.longitude as number | undefined,
                  openingHours: rec.normalizedData.openingHours as string | undefined,
                  website: rec.normalizedData.website as string | undefined,
                  sourceUrl: rec.sourceUrl,
                  license: rec.license,
                  attribution: rec.attribution,
                  sourceConfidence: rec.confidence,
                }),
              );
            }
          }
          return results;
        }

        throw new Error(
          "OSM bulk nationwide polling is disabled by policy. Pass a specific city/state target or use 'Import Permitted CSV' for regional OSM extracts.",
        );
      }),
    { connection, concurrency: 2 },
  );

  return [collegeWorker, gstBusinessWorker, localBusinessWorker];
}
