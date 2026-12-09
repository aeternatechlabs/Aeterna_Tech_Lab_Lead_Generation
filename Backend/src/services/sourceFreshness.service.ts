import { Source } from "../models/Source";
import { EnrichmentJob } from "../models/EnrichmentJob";
import {
  DATA_GOV_MCA_RESOURCE_ID,
  fetchDataGovMcaMetadata,
  type DataGovMcaMetadata,
} from "../integrations/dataGovMca.client";

export async function persistDataGovMcaMetadata(
  metadata: DataGovMcaMetadata,
  checkedAt = new Date(),
) {
  const updateFields: Record<string, unknown> = {
    resourceId: metadata.resourceId || DATA_GOV_MCA_RESOURCE_ID,
    lastCheckedAt: checkedAt,
  };
  if (metadata.resourceTitle) updateFields.resourceTitle = metadata.resourceTitle;
  if (metadata.publishingOrg) updateFields.publishingOrg = metadata.publishingOrg;
  if (metadata.sourcePublishedAt) {
    updateFields.sourcePublishedAt = metadata.sourcePublishedAt;
  }
  if (metadata.sourceUpdatedAt) {
    updateFields.sourceUpdatedAt = metadata.sourceUpdatedAt;
  }
  if (metadata.sourceFrequency) {
    updateFields.sourceFrequency = metadata.sourceFrequency;
  }

  return Source.findOneAndUpdate(
    { code: "data_gov_mca" },
    { $set: updateFields },
    { new: true },
  );
}

export async function refreshDataGovMcaSourceMetadata() {
  const checkedAt = new Date();
  const metadata = await fetchDataGovMcaMetadata();
  const source = await persistDataGovMcaMetadata(metadata, checkedAt);
  return { metadata, source };
}

export async function getSourceFreshnessSnapshot(code = "data_gov_mca") {
  const [source, lastSuccessfulEnrichment] = await Promise.all([
    Source.findOne({ code }).lean(),
    EnrichmentJob.findOne({ status: "completed" })
      .sort({ completedAt: -1 })
      .select("completedAt")
      .lean(),
  ]);

  if (!source) return null;

  return {
    code: source.code,
    name: source.name,
    resourceId: source.resourceId || (code === "data_gov_mca" ? DATA_GOV_MCA_RESOURCE_ID : undefined),
    resourceTitle: source.resourceTitle || source.name,
    publishingOrg: source.publishingOrg || null,
    sourcePublishedAt: source.sourcePublishedAt || null,
    sourceUpdatedAt: source.sourceUpdatedAt || null,
    sourceUpdatedLabel: source.sourceUpdatedAt
      ? new Date(source.sourceUpdatedAt).toISOString()
      : "Not provided by source",
    sourceFrequency: source.sourceFrequency || null,
    lastCheckedAt: source.lastCheckedAt || null,
    lastSuccessfulSyncAt: source.lastSuccessfulSyncAt || null,
    lastSuccessfulEnrichmentAt: lastSuccessfulEnrichment?.completedAt || null,
    nextScheduledSyncAt: source.nextScheduledSyncAt || null,
    lastSyncStatus: source.lastSyncStatus || "idle",
    lastSyncRecordCount: source.lastSyncRecordCount || 0,
    lastSyncDurationMs: source.lastSyncDurationMs || null,
  };
}
