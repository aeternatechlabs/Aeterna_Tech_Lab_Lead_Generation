import { parse } from "csv-parse/sync";
import mongoose from "mongoose";
import {
  checkKpppConnectivity,
  fetchKpppCategoryPage,
  type KpppSearchStatus,
} from "../integrations/kppp.connector";
import { serperSearchProvider } from "../integrations/serper.client";
import { tavilySearchProvider } from "../integrations/tavily.client";
import { exaSearchProvider } from "../integrations/exa.client";
import {
  searchHunterCompanyEmails,
  searchHunterDomainWithMeta,
} from "../integrations/hunter.client";
import type { NormalizedSearchResult } from "../integrations/searchProvider.interface";
import { extractPublicContactsFromHtml } from "./enrichment.service";
import { safeHttpGet } from "../utils/safeHttp";
import { Admin } from "../models/Admin";
import { AuditLog } from "../models/AuditLog";
import { KpppConfig } from "../models/KpppConfig";
import {
  KpppTender,
  type KpppCategory,
  type KpppStatusLabel,
} from "../models/KpppTender";
import { ProjectOpportunity } from "../models/ProjectOpportunity";
import { SyncJob } from "../models/SyncJob";
import { SystemLock } from "../models/SystemLock";
import { ApiError } from "../utils/ApiError";
import {
  computeKpppScore,
  DEFAULT_KPPP_WEIGHTS,
  normalizeKpppRawTender,
  parseKpppDate,
  resolveKpppStatusLabel,
  type KpppScoringWeights,
} from "./kppp.normalizer";

const ALL_CATEGORIES: KpppCategory[] = ["Works", "Goods", "Services"];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getOrCreateKpppConfig() {
  let cfg = await KpppConfig.findOne({ key: "default" }).lean();
  if (!cfg) {
    const created = await KpppConfig.create({ key: "default" });
    cfg = created.toObject();
  }
  return cfg;
}

export async function updateKpppConfig(
  patch: {
    paused?: boolean;
    requestDelayMs?: number;
    maxPagesPerSync?: number;
    pageSize?: number;
    schedules?: Partial<{
      newTendersMinutes: number;
      deadlineChangesMinutes: number;
      statusChangesMinutes: number;
      historicalDailyMinutes: number;
      reconciliationWeeklyMinutes: number;
    }>;
    scoringWeights?: Partial<KpppScoringWeights>;
  },
  adminId?: string,
) {
  const existing = await getOrCreateKpppConfig();
  const nextSchedules = {
    ...(existing.schedules || {}),
    ...(patch.schedules || {}),
  };
  const nextWeights = {
    ...(existing.scoringWeights || DEFAULT_KPPP_WEIGHTS),
    ...(patch.scoringWeights || {}),
  };

  const nextUpdate: Record<string, unknown> = {
    schedules: nextSchedules,
    scoringWeights: nextWeights,
  };
  if (typeof patch.paused === "boolean") {
    nextUpdate.paused = patch.paused;
    nextUpdate.connectionStatus = patch.paused ? "paused" : "idle";
  }
  if (patch.requestDelayMs !== undefined) {
    nextUpdate.requestDelayMs = Math.min(10000, Math.max(100, Number(patch.requestDelayMs)));
  }
  if (patch.maxPagesPerSync !== undefined) {
    nextUpdate.maxPagesPerSync = Math.min(100, Math.max(1, Number(patch.maxPagesPerSync)));
  }
  if (patch.pageSize !== undefined) {
    nextUpdate.pageSize = Math.min(100, Math.max(5, Number(patch.pageSize)));
  }

  const updated = await KpppConfig.findOneAndUpdate(
    { key: "default" },
    { $set: nextUpdate },
    { returnDocument: "after", upsert: true, runValidators: true },
  ).lean();

  if (adminId) {
    await AuditLog.create({
      action: "UPDATE_KPPP_CONFIG",
      actorAdminId: adminId,
      targetType: "KpppConfig",
      targetId: "default",
      metadata: nextUpdate,
    }).catch(() => undefined);
  }

  return updated;
}

export async function syncKpppTenders(options?: {
  categories?: KpppCategory[];
  statuses?: KpppSearchStatus[];
  maxPages?: number;
  pageSize?: number;
  triggerType?: "manual" | "scheduled";
  triggeredBy?: string;
  forceIfPaused?: boolean;
  fetchImpl?: typeof fetch;
}) {
  const cfg = await getOrCreateKpppConfig();
  if (cfg.paused && !options?.forceIfPaused) {
    return {
      skipped: true,
      reason: "KPPP integration is paused.",
      counts: { fetched: 0, added: 0, updated: 0, skipped: 0, failed: 0 },
    };
  }

  const lockKey = "kppp-sync-lock";
  const now = new Date();
  const lockUntil = new Date(now.getTime() + 5 * 60 * 1000);
  const acquired = await SystemLock.findOneAndUpdate(
    {
      key: lockKey,
      $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: { $exists: false } }],
    },
    { $set: { key: lockKey, ownerToken: `kppp-${process.pid}`, lockedUntil: lockUntil } },
    { upsert: true, returnDocument: "after", runValidators: true },
  ).catch(() => null);

  if (!acquired) {
    return {
      skipped: true,
      reason: "Another KPPP sync job is currently running.",
      counts: { fetched: 0, added: 0, updated: 0, skipped: 0, failed: 0 },
    };
  }

  const startedAt = new Date();
  const syncJob = await SyncJob.create({
    sourceCode: "kppp",
    queueName: "kppp-sync",
    triggerType: options?.triggerType ?? "manual",
    triggeredBy: options?.triggeredBy,
    status: "running",
    startedAt,
  });

  const categories = options?.categories?.length ? options.categories : ALL_CATEGORIES;
  const statuses: KpppSearchStatus[] = options?.statuses?.length
    ? options.statuses
    : ["PUBLISHED"];
  const maxPages = options?.maxPages ?? cfg.maxPagesPerSync ?? 5;
  const pageSize = options?.pageSize ?? cfg.pageSize ?? 50;
  const delayMs = cfg.requestDelayMs ?? 300;
  const weights: KpppScoringWeights = {
    valueWeight: cfg.scoringWeights?.valueWeight ?? 35,
    deadlineWeight: cfg.scoringWeights?.deadlineWeight ?? 25,
    categoryWeight: cfg.scoringWeights?.categoryWeight ?? 20,
    completenessWeight: cfg.scoringWeights?.completenessWeight ?? 20,
  };

  const counts = { fetched: 0, added: 0, updated: 0, skipped: 0, failed: 0 };
  const checkpoints: Record<string, { lastTotal: number; lastSyncedAt: Date }> = {
    ...(cfg.checkpoints || {}),
  };

  try {
    await KpppConfig.updateOne(
      { key: "default" },
      { $set: { lastAttemptedSyncAt: startedAt } },
    );

    for (const category of categories) {
      for (const status of statuses) {
        let page = 0;
        let hasNext = true;
        while (hasNext && page < maxPages) {
          const res = await fetchKpppCategoryPage({
            category,
            status,
            page,
            size: pageSize,
            fetchImpl: options?.fetchImpl,
          });

          if (page === 0 && status === "PUBLISHED") {
            checkpoints[category] = {
              lastTotal: res.totalCount,
              lastSyncedAt: new Date(),
            };
          }

          for (const raw of res.items) {
            counts.fetched++;
            try {
              const normalized = normalizeKpppRawTender(raw, category, weights);
              const existing = await KpppTender.findOne({
                tenderCategory: category,
                tenderId: normalized.tenderId,
              });

              if (!existing) {
                await KpppTender.create({
                  ...normalized,
                  importOrigin: "kppp_api",
                  permissionStatus: "authorized",
                  isTestData: false,
                  activityHistory: [
                    {
                      action: "synced_new",
                      note: `Retrieved from KPPP (${category} · ${normalized.sourceStatus})`,
                      actorName: "KPPP Sync",
                      createdAt: new Date(),
                    },
                  ],
                });
                counts.added++;
              } else {
                const statusChanged =
                  existing.statusLabel !== normalized.statusLabel ||
                  existing.sourceStatus !== normalized.sourceStatus;
                const deadlineChanged =
                  (existing.submissionDeadline?.getTime() ?? null) !==
                  (normalized.submissionDeadline?.getTime() ?? null);
                const payloadChanged =
                  existing.sourcePayloadHash !== normalized.sourcePayloadHash;

                if (!statusChanged && !deadlineChanged && !payloadChanged) {
                  await KpppTender.updateOne(
                    { _id: existing._id },
                    { $set: { lastSyncedAt: normalized.lastSyncedAt } },
                  );
                  counts.skipped++;
                } else {
                  const notes: string[] = [];
                  if (statusChanged) {
                    notes.push(
                      `Status changed: ${existing.statusLabel} -> ${normalized.statusLabel}`,
                    );
                  }
                  if (deadlineChanged) {
                    notes.push("Submission deadline updated by KPPP");
                  }
                  if (notes.length === 0) {
                    notes.push("Source tender details updated by KPPP");
                  }

                  await KpppTender.updateOne(
                    { _id: existing._id },
                    {
                      $set: {
                        ...normalized,
                        contactPerson:
                          normalized.contactPerson ?? existing.contactPerson ?? null,
                        contactEmail:
                          normalized.contactEmail ?? existing.contactEmail ?? null,
                        contactPhone:
                          normalized.contactPhone ?? existing.contactPhone ?? null,
                      },
                      $push: {
                        activityHistory: {
                          action: "synced_update",
                          note: notes.join("; "),
                          actorName: "KPPP Sync",
                          createdAt: new Date(),
                        },
                      },
                    },
                  );
                  counts.updated++;
                }
              }
            } catch {
              counts.failed++;
            }
          }

          hasNext = res.hasNext && res.items.length > 0;
          page++;
          if (hasNext && page < maxPages) {
            await sleep(delayMs);
          }
        }
      }
    }

    const finishedAt = new Date();
    const intervalMs =
      (cfg.schedules?.newTendersMinutes ?? 30) * 60 * 1000;
    const nextScheduledSyncAt = new Date(finishedAt.getTime() + intervalMs);

    await KpppConfig.updateOne(
      { key: "default" },
      {
        $set: {
          connectionStatus: cfg.paused ? "paused" : "connected",
          lastSuccessfulSyncAt: finishedAt,
          nextScheduledSyncAt,
          lastError: null,
          checkpoints,
        },
      },
    );

    await SyncJob.updateOne(
      { _id: syncJob._id },
      {
        $set: {
          status: "completed",
          finishedAt,
          durationMs: finishedAt.getTime() - startedAt.getTime(),
          counts,
        },
      },
    );

    if (options?.triggeredBy) {
      await AuditLog.create({
        action: "MANUAL_KPPP_SYNC",
        actorAdminId: options.triggeredBy,
        targetType: "KpppTender",
        targetId: "batch",
        metadata: counts,
      }).catch(() => undefined);
    }

    return { skipped: false, counts, syncJobId: String(syncJob._id) };
  } catch (err) {
    const finishedAt = new Date();
    const msg = err instanceof Error ? err.message : String(err);
    await KpppConfig.updateOne(
      { key: "default" },
      {
        $set: {
          connectionStatus: "error",
          lastError: msg,
        },
      },
    );
    await SyncJob.updateOne(
      { _id: syncJob._id },
      {
        $set: {
          status: "failed",
          finishedAt,
          durationMs: finishedAt.getTime() - startedAt.getTime(),
          counts,
          errorSummary: msg,
        },
      },
    );
    throw err;
  } finally {
    await SystemLock.deleteOne({ key: lockKey }).catch(() => undefined);
  }
}

export async function getKpppStatusAndMetrics(includeProbe = false) {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    cfg,
    total,
    live,
    newLast24h,
    closingSoon,
    closed,
    awarded,
    cancelled,
    worksCount,
    goodsCount,
    servicesCount,
    recentJobs,
    connectivity,
  ] = await Promise.all([
    getOrCreateKpppConfig(),
    KpppTender.countDocuments(),
    KpppTender.countDocuments({ statusLabel: "Live" }),
    KpppTender.countDocuments({ publishedDate: { $gte: yesterday } }),
    KpppTender.countDocuments({ statusLabel: "Closing Soon" }),
    KpppTender.countDocuments({ statusLabel: "Closed" }),
    KpppTender.countDocuments({ statusLabel: "Awarded" }),
    KpppTender.countDocuments({ statusLabel: "Cancelled" }),
    KpppTender.countDocuments({ tenderCategory: "Works" }),
    KpppTender.countDocuments({ tenderCategory: "Goods" }),
    KpppTender.countDocuments({ tenderCategory: "Services" }),
    SyncJob.find({ sourceCode: "kppp" })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    includeProbe ? checkKpppConnectivity() : Promise.resolve(null),
  ]);

  return {
    config: cfg,
    connectivity,
    metrics: {
      total,
      live,
      newLast24h,
      closingSoon,
      closed,
      awarded,
      cancelled,
      worksCount,
      goodsCount,
      servicesCount,
    },
    recentJobs,
  };
}

function buildKpppFilter(query: Record<string, unknown>) {
  const filter: Record<string, unknown> = {};
  const q = String(query.q ?? "").trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { title: rx },
      { tenderReferenceNumber: rx },
      { department: rx },
    ];
  }
  const category = String(query.category ?? "").trim();
  if (category && category !== "all") filter.tenderCategory = category;

  const department = String(query.department ?? "").trim();
  if (department && department !== "all") filter.department = department;

  const district = String(query.district ?? "").trim();
  if (district && district !== "all") {
    const rx = new RegExp(escapeRegex(district), "i");
    filter.$and = [
      ...((filter.$and as unknown[]) || []),
      { $or: [{ district: rx }, { location: rx }] },
    ];
  }

  const statusLabel = String(query.status ?? "").trim();
  if (statusLabel && statusLabel !== "all") filter.statusLabel = statusLabel;

  const assignedTo = String(query.assignedTo ?? "").trim();
  if (assignedTo && assignedTo !== "all") {
    if (assignedTo === "unassigned") {
      filter.assignedTo = null;
    } else if (mongoose.isValidObjectId(assignedTo)) {
      filter.assignedTo = assignedTo;
    }
  }

  const minValue = query.minValue !== undefined && query.minValue !== "" ? Number(query.minValue) : null;
  const maxValue = query.maxValue !== undefined && query.maxValue !== "" ? Number(query.maxValue) : null;
  if (minValue !== null || maxValue !== null) {
    const valFilter: Record<string, number> = {};
    if (minValue !== null && Number.isFinite(minValue)) valFilter.$gte = minValue;
    if (maxValue !== null && Number.isFinite(maxValue)) valFilter.$lte = maxValue;
    if (Object.keys(valFilter).length > 0) filter.tenderValue = valFilter;
  }

  const publishedFrom = parseKpppDate(query.publishedFrom);
  const publishedTo = parseKpppDate(query.publishedTo);
  if (publishedFrom || publishedTo) {
    const pubFilter: Record<string, Date> = {};
    if (publishedFrom) pubFilter.$gte = publishedFrom;
    if (publishedTo) pubFilter.$lte = publishedTo;
    filter.publishedDate = pubFilter;
  }

  const closingFrom = parseKpppDate(query.closingFrom);
  const closingTo = parseKpppDate(query.closingTo);
  if (closingFrom || closingTo) {
    const closeFilter: Record<string, Date> = {};
    if (closingFrom) closeFilter.$gte = closingFrom;
    if (closingTo) closeFilter.$lte = closingTo;
    filter.submissionDeadline = closeFilter;
  }

  const quickFilter = String(query.quickFilter ?? "").trim();
  if (quickFilter === "ready") {
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { contactEmail: { $nin: [null, ""] } },
          { contactPhone: { $nin: [null, ""] } },
        ],
      },
    ];
  } else if (quickFilter === "pending") {
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $and: [
          { $or: [{ contactEmail: null }, { contactEmail: "" }, { contactEmail: { $exists: false } }] },
          { $or: [{ contactPhone: null }, { contactPhone: "" }, { contactPhone: { $exists: false } }] },
        ],
      },
    ];
  } else if (quickFilter === "needs_website") {
    filter.$and = [
      ...((filter.$and as Record<string, unknown>[]) || []),
      {
        $or: [
          { contactEmail: null },
          { contactEmail: "" },
          { contactEmail: { $exists: false } },
        ],
      },
    ];
  }

  return filter;
}

export async function listKpppTenders(query: Record<string, unknown>) {
  const filter = buildKpppFilter(query);
  const page = Math.max(1, Number(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 15)));
  const sortBy = String(query.sortBy ?? "publishedDate").trim();
  const sortOrder = String(query.sortOrder ?? "desc") === "asc" ? 1 : -1;

  const sortMap: Record<string, Record<string, 1 | -1>> = {
    publishedDate: { publishedDate: sortOrder, createdAt: sortOrder },
    deadline: { submissionDeadline: sortOrder, createdAt: -1 },
    tenderValue: { tenderValue: sortOrder, createdAt: -1 },
    score: { leadScore: sortOrder, publishedDate: -1 },
  };
  const sort = sortMap[sortBy] || sortMap.publishedDate;

  const [items, total, departments, districts] = await Promise.all([
    KpppTender.find(filter)
      .sort(sort)
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    KpppTender.countDocuments(filter),
    KpppTender.distinct("department"),
    KpppTender.distinct("district"),
  ]);

  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    facets: {
      departments: departments.filter(Boolean).sort(),
      districts: districts.filter(Boolean).sort(),
    },
  };
}

export async function getKpppTenderById(id: string) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid KPPP tender ID.", "INVALID_ID");
  }
  const tender = await KpppTender.findById(id).lean();
  if (!tender) {
    throw new ApiError(404, "KPPP tender not found.", "NOT_FOUND");
  }
  return tender;
}

export async function updateKpppTenderLead(
  id: string,
  patch: {
    saveAsLead?: boolean;
    assignedTo?: string | null;
    internalNotes?: string;
    followUpDate?: string | null;
    salesStage?: "new" | "contacted" | "qualified" | "rejected";
    reviewStatus?: "pending" | "reviewed" | "qualified" | "rejected";
  },
  admin: { id: string; name?: string },
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid KPPP tender ID.", "INVALID_ID");
  }
  const tender = await KpppTender.findById(id);
  if (!tender) {
    throw new ApiError(404, "KPPP tender not found.", "NOT_FOUND");
  }

  const updates: Record<string, unknown> = {};
  const activityNotes: string[] = [];

  if (patch.assignedTo !== undefined) {
    if (!patch.assignedTo) {
      updates.assignedTo = null;
      updates.assignedToName = null;
      activityNotes.push("Unassigned tender");
    } else if (mongoose.isValidObjectId(patch.assignedTo)) {
      const assignee = await Admin.findById(patch.assignedTo).lean();
      if (!assignee) {
        throw new ApiError(404, "Assigned admin not found.", "ADMIN_NOT_FOUND");
      }
      updates.assignedTo = assignee._id;
      updates.assignedToName = (assignee as { name: string }).name;
      activityNotes.push(`Assigned to ${(assignee as { name: string }).name}`);
    }
  }

  if (patch.internalNotes !== undefined) {
    updates.internalNotes = String(patch.internalNotes).trim();
    activityNotes.push("Updated internal notes");
  }

  if (patch.followUpDate !== undefined) {
    updates.followUpDate = patch.followUpDate
      ? parseKpppDate(patch.followUpDate)
      : null;
    activityNotes.push(
      patch.followUpDate
        ? `Set follow-up date: ${patch.followUpDate.slice(0, 10)}`
        : "Cleared follow-up date",
    );
  }

  if (patch.salesStage !== undefined) {
    updates.salesStage = patch.salesStage;
    activityNotes.push(`Marked stage: ${patch.salesStage}`);
  }

  if (patch.reviewStatus !== undefined) {
    updates.reviewStatus = patch.reviewStatus;
    activityNotes.push(`Marked review: ${patch.reviewStatus}`);
  }

  if (patch.saveAsLead) {
    updates.savedAsLead = true;
    const dedupKey = `kppp:${tender.tenderCategory}:${tender.tenderId}`;
    let opp = await ProjectOpportunity.findOne({ deduplicationKey: dedupKey });
    if (!opp) {
      opp = await ProjectOpportunity.create({
        title: String(tender.title).slice(0, 240),
        normalizedTitle: String(tender.title).trim().toLowerCase(),
        description:
          tender.description ||
          `${tender.title} (${tender.tenderReferenceNumber})`,
        opportunityType: "business_prospect",
        source: "public_business_info",
        sourceName: "Karnataka Public Procurement Portal (KPPP)",
        sourceUrl: tender.originalTenderUrl || undefined,
        sourceRecordId: tender.tenderId,
        deduplicationKey: dedupKey,
        clientName: tender.department || tender.organisation || "Government of Karnataka",
        category: `KPPP ${tender.tenderCategory}`,
        location: tender.location || tender.district || "Karnataka",
        postedAt: tender.publishedDate || undefined,
        deadlineAt: tender.submissionDeadline || undefined,
        budget: {
          min: tender.tenderValue ?? undefined,
          max: tender.tenderValue ?? undefined,
          currency: "INR",
          period: "fixed",
        },
        permissionStatus: "authorized",
        permissionEvidence: "Public KPPP tender portal",
        relevanceScore: tender.leadScore ?? 50,
        createdBy: admin.id,
        updatedBy: admin.id,
        lastCollectedAt: new Date(),
      });
    }
    updates.linkedOpportunityId = opp._id;
    activityNotes.push("Saved as Lead / Project Opportunity");
  }

  const updated = await KpppTender.findByIdAndUpdate(
    id,
    {
      $set: updates,
      ...(activityNotes.length > 0
        ? {
            $push: {
              activityHistory: {
                action: "lead_update",
                note: activityNotes.join("; "),
                actorName: admin.name || "Admin",
                createdAt: new Date(),
              },
            },
          }
        : {}),
    },
    { returnDocument: "after", runValidators: true },
  ).lean();

  await AuditLog.create({
    action: "UPDATE_KPPP_LEAD",
    actorAdminId: admin.id,
    targetType: "KpppTender",
    targetId: id,
    metadata: updates,
  }).catch(() => undefined);

  return updated;
}

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportKpppCsv(query: Record<string, unknown>): Promise<string> {
  const filter = buildKpppFilter(query);
  const rows = await KpppTender.find(filter)
    .sort({ publishedDate: -1 })
    .limit(2000)
    .lean();

  const headers = [
    "tenderId",
    "tenderReferenceNumber",
    "title",
    "tenderCategory",
    "department",
    "location",
    "district",
    "statusLabel",
    "sourceStatus",
    "tenderValue",
    "publishedDate",
    "submissionDeadline",
    "contactPerson",
    "contactEmail",
    "contactPhone",
    "leadScore",
    "salesStage",
    "reviewStatus",
    "originalTenderUrl",
  ];

  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(
      headers
        .map((h) => csvEscape((row as Record<string, unknown>)[h]))
        .join(","),
    );
  }
  return lines.join("\n");
}

export function getKpppCsvTemplate(): string {
  return [
    "tenderId,tenderReferenceNumber,title,tenderCategory,department,location,district,sourceStatus,tenderValue,publishedDate,submissionDeadline,contactPerson,contactEmail,contactPhone,description",
    '999001,PWD/2026-27/OW/WORK_001,"Construction of Rural Road in Udupi",Works,"Public Works Department","Udupi Division Office",Udupi,PUBLISHED,2500000,"08-12-2026 10:00:00","22-12-2026 17:00:00",,,,',
  ].join("\n");
}

export async function importKpppCsv(params: {
  csvText: string;
  dryRun?: boolean;
  sourceName?: string;
  permissionConfirmed?: boolean;
  admin: { id: string; name?: string };
}) {
  if (!params.csvText.trim()) {
    throw new ApiError(400, "CSV content is required.", "EMPTY_CSV");
  }
  if (!params.permissionConfirmed) {
    throw new ApiError(
      400,
      "Please confirm source permission before importing KPPP CSV data.",
      "PERMISSION_REQUIRED",
    );
  }

  let records: Array<Record<string, string>>;
  try {
    records = parse(params.csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;
  } catch (err) {
    throw new ApiError(
      400,
      err instanceof Error ? `Invalid CSV: ${err.message}` : "Invalid CSV format.",
      "INVALID_CSV",
    );
  }

  const preview: Array<Record<string, unknown>> = [];
  const failedRows: Array<{ rowNumber: number; reason: string; raw: Record<string, string> }> = [];
  let created = 0;
  let updated = 0;
  let duplicates = 0;

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const rowNumber = i + 2;
    const tenderId = String(row.tenderId || row.id || "").trim();
    const tenderReferenceNumber = String(
      row.tenderReferenceNumber || row.tenderNumber || "",
    ).trim();
    const title = String(row.title || "").trim();
    const rawCat = String(row.tenderCategory || row.category || "").trim();
    const category = (
      ["Works", "Goods", "Services"].find(
        (c) => c.toLowerCase() === rawCat.toLowerCase(),
      ) || ""
    ) as KpppCategory | "";

    if (!tenderId || !title || !category) {
      failedRows.push({
        rowNumber,
        reason: "Missing required tenderId, title, or valid tenderCategory (Works/Goods/Services).",
        raw: row,
      });
      continue;
    }

    const publishedDate = parseKpppDate(row.publishedDate);
    const submissionDeadline = parseKpppDate(row.submissionDeadline);
    const sourceStatus = String(row.sourceStatus || row.status || "PUBLISHED").trim();
    const statusLabel = resolveKpppStatusLabel(sourceStatus, submissionDeadline);
    const tenderValue = row.tenderValue ? Number(row.tenderValue) : null;
    if (tenderValue !== null && !Number.isFinite(tenderValue)) {
      failedRows.push({
        rowNumber,
        reason: "Invalid numeric tenderValue.",
        raw: row,
      });
      continue;
    }

    const existing = await KpppTender.findOne({
      tenderCategory: category,
      tenderId,
    }).lean();

    const { leadScore, scoreBreakdown } = computeKpppScore({
      tenderValue,
      tenderCategory: category,
      submissionDeadline,
      statusLabel,
      description: row.description?.trim() || null,
      department: row.department?.trim() || null,
      location: row.location?.trim() || null,
      contactEmail: row.contactEmail?.trim() || null,
      contactPhone: row.contactPhone?.trim() || null,
    });

    const normalized = {
      tenderId,
      tenderReferenceNumber:
        tenderReferenceNumber || `KPPP-${category.toUpperCase()}-${tenderId}`,
      title,
      description: row.description?.trim() || null,
      department: row.department?.trim() || null,
      organisation: row.department?.trim() || null,
      tenderCategory: category,
      sourceStatus,
      statusLabel,
      tenderValue,
      publishedDate,
      submissionDeadline,
      location: row.location?.trim() || null,
      district: row.district?.trim() || null,
      state: "Karnataka",
      contactPerson: row.contactPerson?.trim() || null,
      contactEmail: row.contactEmail?.trim() || null,
      contactPhone: row.contactPhone?.trim() || null,
      originalTenderUrl: `https://kppp.karnataka.gov.in/#/portal/view-tender/${encodeURIComponent(tenderId)}`,
      sourceName: params.sourceName?.trim() || "KPPP Permitted CSV Import",
      importOrigin: "kppp_csv" as const,
      permissionStatus: "authorized" as const,
      isTestData: false,
      lastSyncedAt: new Date(),
      leadScore,
      scoreBreakdown,
    };

    if (preview.length < 25) {
      preview.push({
        ...normalized,
        isDuplicate: Boolean(existing),
      });
    }

    if (params.dryRun) {
      if (existing) duplicates++;
      continue;
    }

    if (existing) {
      await KpppTender.updateOne({ _id: existing._id }, { $set: normalized });
      updated++;
    } else {
      await KpppTender.create({
        ...normalized,
        activityHistory: [
          {
            action: "csv_import",
            note: `Imported via CSV (${normalized.sourceName})`,
            actorName: params.admin.name || "Admin",
            createdAt: new Date(),
          },
        ],
      });
      created++;
    }
  }

  if (!params.dryRun) {
    await SyncJob.create({
      sourceCode: "kppp_csv",
      queueName: "kppp-csv",
      triggerType: "manual",
      triggeredBy: params.admin.id,
      status: "completed",
      startedAt: new Date(),
      finishedAt: new Date(),
      counts: {
        fetched: records.length,
        added: created,
        updated,
        skipped: 0,
        failed: failedRows.length,
      },
    }).catch(() => undefined);

    await AuditLog.create({
      action: "IMPORT_KPPP_CSV",
      actorAdminId: params.admin.id,
      targetType: "KpppTender",
      targetId: "csv",
      metadata: {
        totalRows: records.length,
        created,
        updated,
        failed: failedRows.length,
      },
    }).catch(() => undefined);
  }

  return {
    dryRun: Boolean(params.dryRun),
    totalRows: records.length,
    validRows: records.length - failedRows.length,
    created,
    updated,
    duplicates,
    failed: failedRows.length,
    preview,
    failedRows,
  };
}

export async function enrichKpppTenderContacts(
  id: string,
  admin?: { id: string; name?: string },
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid KPPP tender ID.", "INVALID_ID");
  }
  const tender = await KpppTender.findById(id);
  if (!tender) {
    throw new ApiError(404, "KPPP tender not found.", "NOT_FOUND");
  }

  let foundEmail: string | null = tender.contactEmail || null;
  let foundPhone: string | null = tender.contactPhone || null;
  let sourceNote = "";

  // 1. Reuse verified department contact if already discovered on another tender
  if ((!foundEmail || !foundPhone) && tender.department) {
    const peer = await KpppTender.findOne({
      department: tender.department,
      _id: { $ne: tender._id },
      $or: [
        { contactEmail: { $nin: [null, ""] } },
        { contactPhone: { $nin: [null, ""] } },
      ],
    }).lean();

    if (peer) {
      foundEmail = foundEmail || (peer as { contactEmail?: string }).contactEmail || null;
      foundPhone = foundPhone || (peer as { contactPhone?: string }).contactPhone || null;
      sourceNote = "Matched from verified department contact record";
    }
  }

  // 2. Live search + official page contact extraction (Tavily / Exa / Serper + safeHttpGet)
  const providers = [tavilySearchProvider, exaSearchProvider, serperSearchProvider].filter((p) =>
    p.isConfigured(),
  );
  if ((!foundEmail || !foundPhone) && providers.length > 0) {
    const deptQuery = [
      tender.department || tender.organisation || tender.title,
      tender.district || "Karnataka",
      "official contact email phone",
    ]
      .filter(Boolean)
      .join(" ");

    let searchResults: NormalizedSearchResult[] = [];
    let quotaExhaustedCount = 0;
    for (const provider of providers) {
      const res = await provider
        .search(deptQuery, { maxResults: 4, timeoutMs: 10_000 })
        .catch(() => null);
      if (res?.status === "quota_exhausted") {
        quotaExhaustedCount++;
      }
      if (res && res.results.length > 0) {
        searchResults = res.results;
        break;
      }
    }
    if (searchResults.length === 0 && quotaExhaustedCount === providers.length) {
      sourceNote =
        "Search provider credits exhausted (Tavily/Exa/Serper); update API key in Backend/.env";
    }

    const emailRx = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const phoneRx = /(?:\+91[\s-]?)?(?:0\d{2,4}[\s-]?\d{6,8}|[6-9]\d{9})/g;

    for (const r of searchResults) {
      const snippet = `${r.title} ${r.snippet}`;
      if (!foundEmail) {
        const m = snippet.match(emailRx);
        if (m?.[0]) foundEmail = m[0].toLowerCase();
      }
      if (!foundPhone) {
        const p = snippet.match(phoneRx);
        if (p?.[0]) foundPhone = p[0].trim();
      }
      if (foundEmail && foundPhone) {
        sourceNote = `Found via official search (${r.domain || r.url})`;
        break;
      }
    }

    // Fetch top official .gov.in / .nic.in / top result page if still missing
    if (!foundEmail || !foundPhone) {
      const candidateUrls = searchResults
        .map((r) => r.url)
        .filter((u) => /^https?:\/\//i.test(u))
        .slice(0, 2);

      for (const pageUrl of candidateUrls) {
        try {
          const httpRes = await safeHttpGet(pageUrl, {
            maxBytes: 512_000,
            timeoutMs: 8_000,
          });
          if (httpRes.status >= 200 && httpRes.status < 400) {
            const html = httpRes.body.toString("utf8");
            const extracted = extractPublicContactsFromHtml(html);
            if (!foundEmail && extracted.emails[0]) {
              foundEmail = extracted.emails[0];
            }
            if (!foundPhone && extracted.phones[0]) {
              foundPhone = extracted.phones[0];
            }
            if (foundEmail || foundPhone) {
              sourceNote = `Extracted from ${pageUrl}`;
            }
          }
        } catch {
          // Ignore individual unreachable pages
        }
        if (foundEmail && foundPhone) break;
      }
    }

    // Hunter.io fallback ONLY if Tavily/search found no email and HUNTER_API_KEY is configured
    if (!foundEmail && process.env.HUNTER_API_KEY?.trim()) {
      const candidateDomain = searchResults
        .map((r) => r.domain)
        .find((d) => d && !d.includes("kppp.karnataka.gov.in"));
      if (candidateDomain) {
        const hunterRes = await searchHunterDomainWithMeta(candidateDomain);
        if (hunterRes.emails[0]?.email) {
          foundEmail = hunterRes.emails[0].email;
          sourceNote = `Found via Hunter fallback (${candidateDomain})`;
        }
      } else if (tender.department || tender.organisation) {
        const companyQuery = tender.department || tender.organisation || "";
        const hunterCompanyRes = await searchHunterCompanyEmails(companyQuery);
        if (hunterCompanyRes.emails[0]?.email) {
          foundEmail = hunterCompanyRes.emails[0].email;
          sourceNote = `Found via Hunter company lookup (${hunterCompanyRes.domain || companyQuery})`;
        }
      }
    }
  } else if (!foundEmail && process.env.HUNTER_API_KEY?.trim() && (tender.department || tender.organisation)) {
    const companyQuery = tender.department || tender.organisation || "";
    const hunterCompanyRes = await searchHunterCompanyEmails(companyQuery);
    if (hunterCompanyRes.emails[0]?.email) {
      foundEmail = hunterCompanyRes.emails[0].email;
      sourceNote = `Found via Hunter company lookup (${hunterCompanyRes.domain || companyQuery})`;
    }
  }

  const { leadScore, scoreBreakdown } = computeKpppScore({
    tenderValue: tender.tenderValue ?? null,
    tenderCategory: tender.tenderCategory as KpppCategory,
    submissionDeadline: tender.submissionDeadline ?? null,
    statusLabel: tender.statusLabel as KpppStatusLabel,
    description: tender.description ?? null,
    department: tender.department ?? null,
    location: tender.location ?? null,
    contactEmail: foundEmail,
    contactPhone: foundPhone,
  });

  const updated = await KpppTender.findByIdAndUpdate(
    id,
    {
      $set: {
        contactEmail: foundEmail,
        contactPhone: foundPhone,
        leadScore,
        scoreBreakdown,
      },
      $push: {
        activityHistory: {
          action: "enrich_contacts",
          note:
            foundEmail || foundPhone
              ? sourceNote || "Public department contact discovered"
              : "No public contact email/phone found on official pages",
          actorName: admin?.name || "Admin",
          createdAt: new Date(),
        },
      },
    },
    { returnDocument: "after" },
  ).lean();

  return {
    tender: updated,
    found: Boolean(foundEmail || foundPhone),
  };
}

export async function enrichKpppBatchContacts(
  limit = 10,
  admin?: { id: string; name?: string },
) {
  const candidates = await KpppTender.find({
    $or: [
      { contactEmail: { $in: [null, ""] } },
      { contactPhone: { $in: [null, ""] } },
    ],
  })
    .sort({ publishedDate: -1 })
    .limit(Math.min(20, Math.max(1, limit)))
    .select("_id")
    .lean();

  let enrichedCount = 0;
  for (const c of candidates) {
    const res = await enrichKpppTenderContacts(String(c._id), admin).catch(
      () => null,
    );
    if (res?.found) enrichedCount++;
  }

  return {
    processed: candidates.length,
    enrichedCount,
  };
}
