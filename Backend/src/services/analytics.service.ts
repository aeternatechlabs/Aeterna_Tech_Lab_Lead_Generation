import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Contact } from "../models/Contact";
import { EnrichmentJob } from "../models/EnrichmentJob";
import { SyncJob } from "../models/SyncJob";
import { Source } from "../models/Source";
import { getCacheJson, setCacheJson } from "../utils/redisCache";

const ANALYTICS_CACHE_KEY = "cache:analytics:overview";

export async function getIntelligenceDashboardSummary() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    totalCompanies,
    totalBusinesses,
    totalColleges,
    companiesToday,
    businessesToday,
    collegesToday,
    verifiedContacts,
    pendingEnrichment,
    failedSyncJobs,
    enrichedCompanies,
    enrichedBusinesses,
    enrichedColleges,
  ] = await Promise.all([
    Company.countDocuments(),
    Business.countDocuments(),
    College.countDocuments(),
    Company.countDocuments({ discoveredAt: { $gte: startOfToday } }),
    Business.countDocuments({ discoveredAt: { $gte: startOfToday } }),
    College.countDocuments({ discoveredAt: { $gte: startOfToday } }),
    Contact.countDocuments({ enrichmentStatus: "verified" }),
    EnrichmentJob.countDocuments({ status: { $in: ["queued", "running"] } }),
    SyncJob.countDocuments({ status: "failed" }),
    Company.countDocuments({
      crmStage: { $in: ["enriched", "qualified", "contacted", "converted"] },
    }),
    Business.countDocuments({
      crmStage: { $in: ["enriched", "qualified", "contacted", "converted"] },
    }),
    College.countDocuments({
      crmStage: { $in: ["enriched", "qualified", "contacted", "converted"] },
    }),
  ]);

  return {
    totalCompanies,
    totalBusinesses,
    totalColleges,
    discoveredToday: companiesToday + businessesToday + collegesToday,
    newCompaniesToday: companiesToday,
    enrichedLeads: enrichedCompanies + enrichedBusinesses + enrichedColleges,
    verifiedContacts,
    pendingEnrichment,
    failedSyncJobs,
  };
}

export function computeLatencyPercentiles(durations: number[]): {
  count: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
} {
  if (durations.length === 0) {
    return { count: 0, avgMs: 0, p50Ms: 0, p95Ms: 0 };
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p50Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.5));
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    count: sorted.length,
    avgMs: Math.round(sum / sorted.length),
    p50Ms: Math.round(sorted[p50Idx]),
    p95Ms: Math.round(sorted[p95Idx]),
  };
}

export async function getIntelligenceAnalyticsOverview(bypassCache = false) {
  if (!bypassCache) {
    const cached = await getCacheJson<Record<string, unknown>>(
      ANALYTICS_CACHE_KEY,
    );
    if (cached) return cached;
  }

  const [
    summary,
    companyByState,
    businessByCategory,
    sources,
    creditAgg,
    totalContacts,
    verifiedContacts,
    unverifiedContacts,
    invalidContacts,
    emailContacts,
    phoneContacts,
    recentDurations,
  ] = await Promise.all([
    getIntelligenceDashboardSummary(),
    Company.aggregate([
      { $match: { state: { $exists: true, $ne: "" } } },
      { $group: { _id: "$state", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    Business.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    Source.find()
      .select("code name truthfulCadence totalRecordsImported lastSuccessfulSyncAt isEnabled")
      .lean(),
    EnrichmentJob.aggregate([
      {
        $group: {
          _id: "$provider",
          creditsUsed: { $sum: "$creditsUsed" },
          jobs: { $sum: 1 },
        },
      },
    ]),
    Contact.countDocuments(),
    Contact.countDocuments({ enrichmentStatus: "verified" }),
    Contact.countDocuments({ enrichmentStatus: "unverified" }),
    Contact.countDocuments({ enrichmentStatus: "invalid" }),
    Contact.countDocuments({ email: { $exists: true, $nin: ["", null] } }),
    Contact.countDocuments({ phone: { $exists: true, $nin: ["", null] } }),
    EnrichmentJob.find({
      status: "completed",
      durationMs: { $exists: true, $gt: 0 },
    })
      .sort({ createdAt: -1 })
      .limit(500)
      .select("jobType durationMs createdAt")
      .lean(),
  ]);

  const totalEntities =
    summary.totalCompanies + summary.totalBusinesses + summary.totalColleges;

  const websiteDurations = recentDurations
    .filter((j) => j.jobType === "website_discovery")
    .map((j) => Number(j.durationMs || 0));
  const contactDurations = recentDurations
    .filter((j) => j.jobType === "contact_enrichment")
    .map((j) => Number(j.durationMs || 0));
  const lastHourCutoff = Date.now() - 60 * 60 * 1000;
  const jobsLastHour = recentDurations.filter(
    (j) => j.createdAt && new Date(j.createdAt).getTime() >= lastHourCutoff,
  ).length;

  const payload = {
    summary,
    rates: {
      enrichmentRatePct:
        totalEntities > 0
          ? Math.round((summary.enrichedLeads / totalEntities) * 100)
          : 0,
      contactVerificationRatePct:
        totalContacts > 0
          ? Math.round((verifiedContacts / totalContacts) * 100)
          : 0,
    },
    enrichmentPerformance: {
      websiteDiscovery: computeLatencyPercentiles(websiteDurations),
      contactEnrichment: computeLatencyPercentiles(contactDurations),
      jobsLastHour,
    },
    contactQuality: {
      totalContacts,
      verifiedEmails: verifiedContacts,
      unverifiedContacts,
      invalidContacts,
      emailContacts,
      phoneContacts,
    },
    byState: companyByState.map((s) => ({ state: s._id, count: s.count })),
    byCategory: businessByCategory.map((c) => ({
      category: c._id,
      count: c.count,
    })),
    sources,
    apiUsage: creditAgg,
    generatedAt: new Date().toISOString(),
  };

  await setCacheJson(ANALYTICS_CACHE_KEY, payload, 300);
  return payload;
}
