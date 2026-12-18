import type { Request, Response } from "express";
import { createHash } from "node:crypto";
import { Company } from "../models/Company";
import { Business } from "../models/Business";
import { College } from "../models/College";
import { Contact } from "../models/Contact";
import { LeadActivity } from "../models/LeadActivity";
import { SourceRecord } from "../models/SourceRecord";
import { AuditLog } from "../models/AuditLog";
import { StateSyncStatus } from "../models/StateSyncStatus";
import { INDIA_STATE_CONFIGS } from "../constants/sources.constants";
import { normalizeIndianState } from "../services/geoNormalization.service";
import { ApiError } from "../utils/ApiError";
import { enqueueEntityEnrichmentPipeline } from "../queues/enrichmentQueues";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { evaluateEnrichmentEligibility } from "../services/enrichmentEligibility.service";
import {
  getAutomationBacklogSummary,
  runEnrichmentDispatcherTick,
} from "../services/enrichmentDispatcher.service";
import {
  fetchTavilyAccountUsage,
  getAllProviderHealthStates,
  getAutomationConfig,
  getDispatcherRunState,
  getProviderBudgetSnapshot,
  updateAutomationConfig,
} from "../services/providerBudget.service";
import { getWorkerHealthStatus } from "../services/workerHealth.service";
import { getSearchProvidersComparison } from "../services/searchProviderManager.service";
import { runSearchDiscovery } from "../services/searchDiscovery.service";
import {
  listDiscoveryCandidates,
  persistSearchCandidates,
} from "../services/discoveryCandidate.service";
import { DiscoveryCandidate } from "../models/DiscoveryCandidate";
import {
  upsertBusinessRecord,
  upsertCollegeRecord,
  upsertCompanyRecord,
} from "../services/deduplication.service";
import {
  getIntelligenceAnalyticsOverview,
  getIntelligenceDashboardSummary,
} from "../services/analytics.service";
import { enrichBusinessEmail } from "../services/emailEnrichment.service";
import type { CrmLeadStage, EntityType } from "../types/organisation.types";

function parsePagination(req: Request) {
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize || 20)));
  return { page, pageSize };
}

async function attachPrimaryContacts<T extends { _id: unknown }>(
  entityType: EntityType,
  items: T[],
) {
  if (items.length === 0) return items;
  const ids = items.map((i) => i._id);
  const contacts = await Contact.find({
    entityType,
    entityId: { $in: ids },
    enrichmentStatus: { $ne: "suppressed" },
  })
    .select("entityId email phone enrichmentStatus")
    .lean();

  const byEntity = new Map<
    string,
    { primaryEmail?: string; primaryPhone?: string; contactCount: number }
  >();

  for (const c of contacts) {
    const key = String(c.entityId);
    const cur = byEntity.get(key) || { contactCount: 0 };
    cur.contactCount += 1;
    if (!cur.primaryEmail && c.email) cur.primaryEmail = c.email;
    if (!cur.primaryPhone && c.phone) cur.primaryPhone = c.phone;
    byEntity.set(key, cur);
  }

  return items.map((item) => ({
    ...item,
    ...(byEntity.get(String(item._id)) || { contactCount: 0 }),
  }));
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function applyEnrichmentListFilters(
  req: Request,
  filter: Record<string, unknown>,
): void {
  const outcome =
    typeof req.query.enrichmentOutcome === "string"
      ? req.query.enrichmentOutcome.trim()
      : "";
  if (outcome) {
    if (outcome === "failed") {
      filter.enrichmentOutcome = {
        $in: ["failed_provider", "failed_extraction"],
      };
    } else if (outcome === "pending") {
      filter.$and = [
        ...((filter.$and as Record<string, unknown>[]) || []),
        {
          $or: [
            { enrichmentOutcome: "pending" },
            { enrichmentOutcome: null },
            { enrichmentOutcome: { $exists: false } },
          ],
        },
      ];
    } else {
      filter.enrichmentOutcome = outcome;
    }
  }

  const websiteStatus =
    typeof req.query.websiteStatus === "string"
      ? req.query.websiteStatus.trim()
      : "";
  if (websiteStatus) {
    filter.websiteStatus = websiteStatus;
  }

  if (req.query.opportunity === "web_dev") {
    filter.websiteStatus = {
      $in: [
        "no_website_found",
        "social_only",
        "website_outdated",
        "website_needs_improvement",
        "website_inactive",
      ],
    };
  }
}

function validateEntityTypeAndId(req: Request): {
  entityType: EntityType;
  id: string;
} {
  const entityType = String(req.params.entityType || "").trim() as EntityType;
  const id = String(req.params.id || "").trim();

  if (!["company", "business", "college"].includes(entityType)) {
    throw new ApiError(400, "Invalid entityType.", "INVALID_ENTITY_TYPE");
  }
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid entity ID.", "INVALID_ID");
  }
  return { entityType, id };
}

export const getDashboardSummary = async (_req: Request, res: Response) => {
  const summary = await getIntelligenceDashboardSummary();
  res.status(200).json({ success: true, data: { summary } });
};

export const discoverSearchResults = async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    query?: unknown;
    entityName?: unknown;
    identifiers?: unknown;
  };

  const query = typeof body.query === "string" ? body.query.trim() : "";
  const entityName =
    typeof body.entityName === "string" ? body.entityName.trim() : undefined;
  const identifiers = Array.isArray(body.identifiers)
    ? body.identifiers.filter(
        (value): value is string =>
          typeof value === "string" && value.trim().length > 0,
      ).slice(0, 10)
    : [];

  if (!query || query.length > 500) {
    throw new ApiError(
      400,
      "A search query between 1 and 500 characters is required.",
      "INVALID_SEARCH_QUERY",
    );
  }
  if (entityName && entityName.length > 160) {
    throw new ApiError(400, "entityName must be 160 characters or fewer.", "INVALID_ENTITY_NAME");
  }

  const result = await runSearchDiscovery({
    query,
    entityName,
    identifiers,
  });
  const persistence = await persistSearchCandidates(query, result);

  res.status(200).json({
    success: true,
    data: {
      query,
      results: result.results,
      pickedWebsite: result.picked,
      providerUsed: result.providerUsed,
      providersAttempted: result.providersAttempted,
      totalCreditsUsed: result.totalCreditsUsed,
      durationMs: result.durationMs,
      savedCandidates: persistence.savedCount,
    },
  });
};

export const listSearchCandidates = async (req: Request, res: Response) => {
  const { page, pageSize } = parsePagination(req);
  const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
  const validStatuses = ["pending", "approved", "rejected", "imported"];
  if (status && !validStatuses.includes(status)) {
    throw new ApiError(400, "Invalid discovery review status.", "INVALID_REVIEW_STATUS");
  }
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 160) : "";
  const result = await listDiscoveryCandidates({
    status: status || undefined,
    query: query || undefined,
    page,
    pageSize,
  });
  res.status(200).json({ success: true, data: result });
};

export const reviewSearchCandidate = async (req: Request, res: Response) => {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    throw new ApiError(400, "Invalid discovery candidate ID.", "INVALID_CANDIDATE_ID");
  }
  const body = (req.body || {}) as { status?: unknown; note?: unknown };
  if (body.status !== "approved" && body.status !== "rejected") {
    throw new ApiError(400, "Status must be approved or rejected.", "INVALID_REVIEW_STATUS");
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const updated = await DiscoveryCandidate.findOneAndUpdate(
    { _id: id, reviewStatus: "pending" },
    { $set: { reviewStatus: body.status, reviewedAt: new Date(), reviewNote: note } },
    { new: true },
  ).lean();
  if (!updated) {
    throw new ApiError(404, "Pending discovery candidate not found.", "CANDIDATE_NOT_PENDING");
  }
  res.status(200).json({ success: true, data: { candidate: updated } });
};

export const importApprovedSearchCandidate = async (req: Request, res: Response) => {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    throw new ApiError(400, "Invalid discovery candidate ID.", "INVALID_CANDIDATE_ID");
  }

  const body = (req.body || {}) as {
    entityType?: unknown;
    name?: unknown;
    category?: unknown;
    institutionType?: unknown;
    state?: unknown;
    city?: unknown;
  };
  const entityType = body.entityType;
  if (!["company", "business", "college"].includes(String(entityType))) {
    throw new ApiError(400, "Choose company, business, or college.", "INVALID_ENTITY_TYPE");
  }

  const candidate = await DiscoveryCandidate.findOne({
    _id: id,
    reviewStatus: "approved",
  }).lean();
  if (!candidate) {
    throw new ApiError(404, "Only approved candidates can be imported.", "CANDIDATE_NOT_APPROVED");
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 180) : candidate.title?.trim();
  if (!name) {
    throw new ApiError(400, "A record name is required.", "INVALID_CANDIDATE_NAME");
  }
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 100) : "";
  const institutionType =
    typeof body.institutionType === "string"
      ? body.institutionType.trim().slice(0, 100)
      : "";
  if (entityType === "business" && !category) {
    throw new ApiError(400, "Business category is required.", "BUSINESS_CATEGORY_REQUIRED");
  }
  if (entityType === "college" && !institutionType) {
    throw new ApiError(400, "Institution type is required.", "INSTITUTION_TYPE_REQUIRED");
  }

  const sourceRecordId = createHash("sha256")
    .update(`${entityType}:${candidate.url}`)
    .digest("hex");
  const rawPayload = {
    discoveryCandidateId: String(candidate._id),
    query: candidate.query,
    provider: candidate.provider,
    title: candidate.title,
    url: candidate.url,
    domain: candidate.domain,
    snippet: candidate.snippet,
    retrievedAt: candidate.retrievedAt,
  };
  const website = candidate.isPickedWebsite ? candidate.url : undefined;
  const state = typeof body.state === "string" ? body.state.trim().slice(0, 100) : undefined;
  const city = typeof body.city === "string" ? body.city.trim().slice(0, 100) : undefined;

  const imported =
    entityType === "company"
      ? await upsertCompanyRecord({
          source: "web_search",
          sourceRecordId,
          rawPayload,
          legalName: name,
          website,
          state,
          city,
        })
      : entityType === "business"
      ? await upsertBusinessRecord({
          source: "web_search",
          sourceRecordId,
          rawPayload,
          businessName: name,
          category,
          website,
          state,
          city,
          sourceUrl: candidate.url,
          sourceConfidence: candidate.confidence,
        })
      : await upsertCollegeRecord({
          source: "web_search",
          sourceRecordId,
          rawPayload,
          institutionName: name,
          institutionType,
          website,
          state,
          city,
          sourceUrl: candidate.url,
          sourceConfidence: candidate.confidence,
        });

  await DiscoveryCandidate.updateOne(
    { _id: candidate._id, reviewStatus: "approved" },
    {
      $set: {
        reviewStatus: "imported",
        importedEntityType: entityType,
        importedEntityId: imported.entityId,
        reviewedAt: new Date(),
      },
    },
  );

  res.status(201).json({
    success: true,
    data: {
      entityType,
      entityId: imported.entityId,
      action: imported.action,
      candidateDuplicateOf: imported.candidateDuplicateOf,
    },
  });
};

export const getAnalyticsOverview = async (req: Request, res: Response) => {
  const refresh = req.query.refresh === "true";
  const analytics = await getIntelligenceAnalyticsOverview(refresh);
  res.status(200).json({ success: true, data: analytics });
};

export const listCompanies = async (req: Request, res: Response) => {
  const { page, pageSize } = parsePagination(req);
  const filter: Record<string, unknown> = {};

  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = [{ legalName: rx }, { cin: rx }, { llpin: rx }];
  }
  if (typeof req.query.cin === "string" && req.query.cin.trim()) {
    filter.cin = req.query.cin.trim().toUpperCase();
  }
  if (typeof req.query.state === "string" && req.query.state.trim()) {
    filter.state = new RegExp(`^${escapeRegex(req.query.state.trim())}$`, "i");
  }
  if (typeof req.query.industry === "string" && req.query.industry.trim()) {
    filter.industrialClassification = new RegExp(
      escapeRegex(req.query.industry.trim()),
      "i",
    );
  }
  if (typeof req.query.status === "string" && req.query.status.trim()) {
    filter.companyStatus = new RegExp(
      escapeRegex(req.query.status.trim()),
      "i",
    );
  }
  applyEnrichmentListFilters(req, filter);

  const [rawItems, total] = await Promise.all([
    Company.find(filter)
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Company.countDocuments(filter),
  ]);

  const items = await attachPrimaryContacts("company", rawItems);

  res.status(200).json({
    success: true,
    data: { items, pagination: { page, pageSize, total } },
  });
};

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value).trim();
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function exportReadyContactsCsvForEntity(
  req: Request,
  res: Response,
  config: {
    entityType: "company" | "business" | "college";
    model: {
      find: (filter: Record<string, unknown>) => {
        select: (fields: string) => {
          sort: (sort: Record<string, 1 | -1>) => {
            lean: () => Promise<Array<Record<string, unknown>>>;
          };
        };
      };
    };
    nameField: "legalName" | "businessName" | "institutionName";
    searchFields: string[];
    filenamePrefix: string;
  },
) {
  const filter: Record<string, unknown> = {};

  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = config.searchFields.map((field) => ({ [field]: rx }));
  }
  if (typeof req.query.state === "string" && req.query.state.trim()) {
    filter.state = new RegExp(`^${escapeRegex(req.query.state.trim())}$`, "i");
  }

  const contacts = await Contact.find({
    entityType: config.entityType,
    enrichmentStatus: { $ne: "suppressed" },
    $or: [
      { email: { $nin: [null, ""] } },
      { phone: { $nin: [null, ""] } },
    ],
  })
    .select("entityId email phone")
    .lean();

  const contactsByEntity = new Map<
    string,
    { emails: Set<string>; phones: Set<string> }
  >();

  for (const c of contacts) {
    const key = String(c.entityId);
    let bucket = contactsByEntity.get(key);
    if (!bucket) {
      bucket = { emails: new Set<string>(), phones: new Set<string>() };
      contactsByEntity.set(key, bucket);
    }
    const email = typeof c.email === "string" ? c.email.trim() : "";
    const phone = typeof c.phone === "string" ? c.phone.trim() : "";
    if (email) bucket.emails.add(email);
    if (phone) bucket.phones.add(phone);
  }

  const entityIds = Array.from(contactsByEntity.keys());
  const entities =
    entityIds.length > 0
      ? await config.model
          .find({ ...filter, _id: { $in: entityIds } })
          .select(`${config.nameField} website`)
          .sort({ createdAt: -1, leadScore: -1 })
          .lean()
      : [];

  const lines: string[] = ["Name,Contact"];
  for (const entity of entities) {
    const bucket = contactsByEntity.get(String(entity._id));
    if (!bucket) continue;
    const website =
      typeof entity.website === "string" ? entity.website.trim() : "";
    const contactParts = [
      ...Array.from(bucket.emails),
      ...Array.from(bucket.phones),
      ...(website ? [website] : []),
    ];
    if (contactParts.length === 0) continue;
    lines.push(
      `${escapeCsvCell(entity[config.nameField])},${escapeCsvCell(contactParts.join(" | "))}`,
    );
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${config.filenamePrefix}-ready-to-contact-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(lines.join("\n"));
}

export const exportCompaniesReadyContactsCsv = async (
  req: Request,
  res: Response,
) =>
  exportReadyContactsCsvForEntity(req, res, {
    entityType: "company",
    model: Company as any,
    nameField: "legalName",
    searchFields: ["legalName", "cin", "llpin"],
    filenamePrefix: "companies",
  });

export const exportBusinessesReadyContactsCsv = async (
  req: Request,
  res: Response,
) =>
  exportReadyContactsCsvForEntity(req, res, {
    entityType: "business",
    model: Business as any,
    nameField: "businessName",
    searchFields: ["businessName", "gstin", "udyamNumber"],
    filenamePrefix: "businesses",
  });

export const exportCollegesReadyContactsCsv = async (
  req: Request,
  res: Response,
) =>
  exportReadyContactsCsvForEntity(req, res, {
    entityType: "college",
    model: College as any,
    nameField: "institutionName",
    searchFields: ["institutionName", "aisheCode", "affiliatedUniversity"],
    filenamePrefix: "colleges",
  });

export const listBusinesses = async (req: Request, res: Response) => {
  const { page, pageSize } = parsePagination(req);
  const filter: Record<string, unknown> = {};

  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = [
      { businessName: rx },
      { gstin: rx },
      { udyamNumber: rx },
    ];
  }
  if (typeof req.query.state === "string" && req.query.state.trim()) {
    filter.state = new RegExp(`^${escapeRegex(req.query.state.trim())}$`, "i");
  }
  if (typeof req.query.district === "string" && req.query.district.trim()) {
    filter.district = new RegExp(escapeRegex(req.query.district.trim()), "i");
  }
  if (typeof req.query.city === "string" && req.query.city.trim()) {
    filter.city = new RegExp(escapeRegex(req.query.city.trim()), "i");
  }
  if (typeof req.query.category === "string" && req.query.category.trim()) {
    filter.category = new RegExp(escapeRegex(req.query.category.trim()), "i");
  }
  if (typeof req.query.source === "string" && req.query.source.trim()) {
    filter.source = req.query.source.trim();
  }
  if (typeof req.query.minScore === "string" && Number(req.query.minScore) > 0) {
    filter.leadScore = { $gte: Number(req.query.minScore) };
  }
  if (req.query.hasWebsite === "true") {
    filter.website = { $exists: true, $nin: ["", null] };
  } else if (req.query.hasWebsite === "false") {
    filter.$and = [
      ...(Array.isArray(filter.$and) ? (filter.$and as Record<string, unknown>[]) : []),
      { $or: [{ website: { $exists: false } }, { website: { $in: ["", null] } }] },
    ];
  }
  applyEnrichmentListFilters(req, filter);

  const [rawItems, total] = await Promise.all([
    Business.find(filter)
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Business.countDocuments(filter),
  ]);

  const items = await attachPrimaryContacts("business", rawItems);

  res.status(200).json({
    success: true,
    data: { items, pagination: { page, pageSize, total } },
  });
};

export const listColleges = async (req: Request, res: Response) => {
  const { page, pageSize } = parsePagination(req);
  const filter: Record<string, unknown> = {};

  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = [{ institutionName: rx }, { aisheCode: rx }, { aicteId: rx }];
  }
  if (typeof req.query.state === "string" && req.query.state.trim()) {
    filter.state = new RegExp(`^${escapeRegex(req.query.state.trim())}$`, "i");
  }
  if (typeof req.query.district === "string" && req.query.district.trim()) {
    filter.district = new RegExp(
      escapeRegex(req.query.district.trim()),
      "i",
    );
  }
  if (
    typeof req.query.institutionType === "string" &&
    req.query.institutionType.trim()
  ) {
    filter.institutionType = new RegExp(
      escapeRegex(req.query.institutionType.trim()),
      "i",
    );
  }
  if (
    typeof req.query.affiliatedUniversity === "string" &&
    req.query.affiliatedUniversity.trim()
  ) {
    filter.affiliatedUniversity = new RegExp(
      escapeRegex(req.query.affiliatedUniversity.trim()),
      "i",
    );
  }
  if (
    typeof req.query.academicYear === "string" &&
    req.query.academicYear.trim()
  ) {
    filter.academicYear = req.query.academicYear.trim();
  }
  if (typeof req.query.source === "string" && req.query.source.trim()) {
    filter.source = req.query.source.trim();
  }
  if (req.query.hasWebsite === "true") {
    filter.website = { $exists: true, $nin: ["", null] };
  } else if (req.query.hasWebsite === "false") {
    filter.$and = [
      ...(Array.isArray(filter.$and) ? (filter.$and as Record<string, unknown>[]) : []),
      { $or: [{ website: { $exists: false } }, { website: { $in: ["", null] } }] },
    ];
  }
  applyEnrichmentListFilters(req, filter);

  const [rawItems, total] = await Promise.all([
    College.find(filter)
      .sort({ createdAt: -1, leadScore: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    College.countDocuments(filter),
  ]);

  const items = await attachPrimaryContacts("college", rawItems);

  res.status(200).json({
    success: true,
    data: { items, pagination: { page, pageSize, total } },
  });
};

export const getLeadDetail = async (req: Request, res: Response) => {
  const { entityType, id } = validateEntityTypeAndId(req);

  const entity =
    entityType === "company"
      ? await Company.findById(id).lean()
      : entityType === "business"
      ? await Business.findById(id).lean()
      : await College.findById(id).lean();

  if (!entity) {
    throw new ApiError(404, "Lead record not found.", "LEAD_NOT_FOUND");
  }

  const [contacts, activities, sourceRecords] = await Promise.all([
    Contact.find({ entityType, entityId: id }).lean(),
    LeadActivity.find({ entityType, entityId: id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("actorId", "name email")
      .lean(),
    SourceRecord.find({ entityType, entityId: id })
      .select("source sourceRecordId sourceUpdatedAt fetchedAt payloadHash")
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: { entityType, entity, contacts, activities, sourceRecords },
  });
};

export const updateLeadCrmState = async (req: Request, res: Response) => {
  const { entityType, id } = validateEntityTypeAndId(req);
  const { crmStage, assignedTo } = (req.body || {}) as {
    crmStage?: CrmLeadStage;
    assignedTo?: string;
  };

  const validStages: CrmLeadStage[] = [
    "new",
    "enriched",
    "qualified",
    "contacted",
    "converted",
    "suppressed",
  ];
  if (crmStage && !validStages.includes(crmStage)) {
    throw new ApiError(400, "Invalid crmStage value.", "INVALID_CRM_STAGE");
  }

  const updatePatch: Record<string, unknown> = {};
  if (crmStage) updatePatch.crmStage = crmStage;
  if (assignedTo !== undefined) updatePatch.assignedTo = assignedTo || null;

  const updated =
    entityType === "company"
      ? await Company.findByIdAndUpdate(id, { $set: updatePatch }, { new: true })
      : entityType === "business"
      ? await Business.findByIdAndUpdate(id, { $set: updatePatch }, { new: true })
      : await College.findByIdAndUpdate(id, { $set: updatePatch }, { new: true });

  if (!updated) {
    throw new ApiError(404, "Lead record not found.", "LEAD_NOT_FOUND");
  }

  await LeadActivity.create({
    entityType,
    entityId: id,
    activityType: crmStage ? "stage_change" : "assignment",
    summary: crmStage
      ? `Updated CRM stage to "${crmStage}"`
      : "Updated lead assignment",
    actorId: req.admin?.id,
    metadata: updatePatch,
  });

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "LEAD_CRM_UPDATED",
    targetType: entityType,
    targetId: id,
    details: updatePatch,
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, data: { entity: updated } });
};

export const addLeadActivity = async (req: Request, res: Response) => {
  const { entityType, id } = validateEntityTypeAndId(req);
  const { activityType, summary } = (req.body || {}) as {
    activityType?: "note" | "call" | "email";
    summary?: string;
  };

  if (!summary?.trim()) {
    throw new ApiError(400, "Activity summary is required.", "INVALID_ACTIVITY");
  }

  const activity = await LeadActivity.create({
    entityType,
    entityId: id,
    activityType: activityType || "note",
    summary: summary.trim(),
    actorId: req.admin?.id,
  });

  res.status(201).json({ success: true, data: { activity } });
};

export const triggerEntityEnrichment = async (req: Request, res: Response) => {
  const automationConfig = await getAutomationConfig();
  if (!automationConfig.automationEnabled) {
    throw new ApiError(409, "Global enrichment automation is paused. Resume it before queuing enrichment jobs.", "AUTOMATION_PAUSED");
  }
  const { entityType, id } = validateEntityTypeAndId(req);
  const { forceRefresh = true } = (req.body || {}) as { forceRefresh?: boolean };

  const doc =
    entityType === "company"
      ? await Company.findById(id).select("crmStage websiteStatus website enrichmentOutcome lastEnrichedAt").lean()
      : entityType === "business"
      ? await Business.findById(id).select("crmStage websiteStatus website enrichmentOutcome lastEnrichedAt").lean()
      : await College.findById(id).select("crmStage websiteStatus website enrichmentOutcome lastEnrichedAt").lean();

  if (!doc) {
    throw new ApiError(404, "Entity record not found.", "ENTITY_NOT_FOUND");
  }

  const hasContacts = Boolean(
    await Contact.exists({
      entityType,
      entityId: id,
      enrichmentStatus: { $ne: "suppressed" },
    })
  );

  const eligibility = evaluateEnrichmentEligibility(
    { ...doc, hasContacts },
    { forceRefresh }
  );

  if (!eligibility.eligible) {
    res.status(200).json({
      success: true,
      message: `Enrichment skipped (${eligibility.reason}).`,
      data: {
        queued: false,
        reason: eligibility.reason,
        queuedJobId: "",
      },
    });
    return;
  }

  const enqueueResult = await enqueueEntityEnrichmentPipeline(entityType, id, {
    forceRefresh,
    startAtStage: eligibility.targetStage,
  });

  res.status(enqueueResult.queued ? 202 : 200).json({
    success: true,
    message: enqueueResult.queued
      ? "Enrichment pipeline queued."
      : `Enrichment job already active (${enqueueResult.reason || "in_progress"}).`,
    data: {
      queued: enqueueResult.queued,
      reason: enqueueResult.reason || eligibility.reason,
      queuedJobId: enqueueResult.jobId || "",
    },
  });
};

export const triggerBatchEnrichment = async (req: Request, res: Response) => {
  const automationConfig = await getAutomationConfig();
  if (!automationConfig.automationEnabled) {
    throw new ApiError(409, "Global enrichment automation is paused. Resume it before queuing enrichment jobs.", "AUTOMATION_PAUSED");
  }
  const {
    entityType = "company",
    limit = ENRICHMENT_CONFIG.batchSize,
    forceRefresh = false,
  } = (req.body || {}) as {
    entityType?: EntityType;
    limit?: number;
    forceRefresh?: boolean;
  };
  if (!["company", "business", "college"].includes(entityType)) {
    throw new ApiError(400, "Invalid entityType.", "INVALID_ENTITY_TYPE");
  }

  const batchCap = Math.min(25, Math.max(1, Number(limit || ENRICHMENT_CONFIG.batchSize)));
  const scanLimit = batchCap * 4;
  const filter = {
    crmStage: { $ne: "suppressed" },
  };

  const selectFields = "_id crmStage websiteStatus website enrichmentOutcome lastEnrichedAt";
  const docs =
    entityType === "company"
      ? await Company.find(filter).sort({ createdAt: -1 }).limit(scanLimit).select(selectFields).lean()
      : entityType === "business"
      ? await Business.find(filter).sort({ createdAt: -1 }).limit(scanLimit).select(selectFields).lean()
      : await College.find(filter).sort({ createdAt: -1 }).limit(scanLimit).select(selectFields).lean();

  const candidateIds = docs.map((d) => d._id);
  const contactedIds = new Set(
    (
      await Contact.distinct("entityId", {
        entityType,
        entityId: { $in: candidateIds },
        enrichmentStatus: { $ne: "suppressed" },
      })
    ).map((oid) => String(oid))
  );

  let queuedCount = 0;
  let skippedCount = 0;
  let alreadyCompletedCount = 0;

  for (const doc of docs) {
    const eligibility = evaluateEnrichmentEligibility(
      {
        ...doc,
        hasContacts: contactedIds.has(String(doc._id)),
      },
      { forceRefresh }
    );

    if (!eligibility.eligible) {
      if (
        eligibility.reason === "already_enriched" ||
        eligibility.reason === "cooldown_no_contacts"
      ) {
        alreadyCompletedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    if (queuedCount >= batchCap) {
      break;
    }

    const enqueueResult = await enqueueEntityEnrichmentPipeline(
      entityType,
      String(doc._id),
      {
        forceRefresh,
        startAtStage: eligibility.targetStage,
      }
    );

    if (enqueueResult.queued) {
      queuedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  res.status(202).json({
    success: true,
    message: `Queued ${queuedCount} ${entityType} record(s) (${alreadyCompletedCount} already completed, ${skippedCount} skipped).`,
    data: {
      queuedCount,
      skippedCount,
      alreadyCompletedCount,
    },
  });
};

export const getStatesCoverageReport = async (_req: Request, res: Response) => {
  const [companyCounts, businessCounts, collegeCounts, companyAreas, businessAreas, collegeAreas, syncStatuses] = await Promise.all([
    Company.aggregate([
      { $group: { _id: { $toLower: "$state" }, count: { $sum: 1 } } },
    ]),
    Business.aggregate([
      { $group: { _id: { $toLower: "$state" }, count: { $sum: 1 } } },
    ]),
    College.aggregate([
      { $group: { _id: { $toLower: "$state" }, count: { $sum: 1 } } },
    ]),
    Company.aggregate([
      { $match: { state: { $type: "string", $ne: "" } } },
      { $group: { _id: { state: "$state", district: { $ifNull: ["$city", ""] } }, count: { $sum: 1 } } },
    ]),
    Business.aggregate([
      { $match: { state: { $type: "string", $ne: "" } } },
      { $group: { _id: { state: "$state", district: { $ifNull: ["$district", "$city"] } }, count: { $sum: 1 } } },
    ]),
    College.aggregate([
      { $match: { state: { $type: "string", $ne: "" } } },
      { $group: { _id: { state: "$state", district: { $ifNull: ["$district", "$city"] } }, count: { $sum: 1 } } },
    ]),
    StateSyncStatus.find({ sourceCode: "data_gov_mca" }).lean(),
  ]);

  const toStateCountMap = (rows: Array<{ _id: string; count: number }>) => {
    const map = new Map<string, number>();
    for (const row of rows) {
      const state = normalizeIndianState(row._id);
      if (state) map.set(state, (map.get(state) || 0) + row.count);
    }
    return map;
  };
  const companyCountMap = toStateCountMap(companyCounts);
  const businessCountMap = toStateCountMap(businessCounts);
  const collegeCountMap = toStateCountMap(collegeCounts);

  const districtMap = new Map<string, Map<string, { name: string; companies: number; businesses: number; colleges: number }>>();
  const addAreaCounts = (rows: Array<{ _id: { state: string; district?: string }; count: number }>, kind: "companies" | "businesses" | "colleges") => {
    for (const row of rows) {
      const state = normalizeIndianState(row._id?.state);
      const district = String(row._id?.district || "").trim();
      if (!state || !district) continue;
      if (!districtMap.has(state)) districtMap.set(state, new Map());
      const areas = districtMap.get(state)!;
      const key = district.toLowerCase();
      const current = areas.get(key) || { name: district, companies: 0, businesses: 0, colleges: 0 };
      current[kind] += row.count;
      areas.set(key, current);
    }
  };
  addAreaCounts(companyAreas, "companies");
  addAreaCounts(businessAreas, "businesses");
  addAreaCounts(collegeAreas, "colleges");

  const statusMap = new Map<string, (typeof syncStatuses)[number]>();
  for (const st of syncStatuses) {
    statusMap.set(st.stateCode, st);
  }

  // MCA's legacy dataset exposes the merged Dadra & Nagar Haveli and Daman & Diu
  // territory as two historical filter values. Keep both ingestion cursors, but
  // report the current administrative geography as one of India's 8 UTs.
  const reportConfigs = INDIA_STATE_CONFIGS
    .filter((cfg) => cfg.code !== "DD")
    .map((cfg) => cfg.code === "DN"
      ? {
          ...cfg,
          code: "DH",
          name: "Dadra and Nagar Haveli and Daman and Diu",
          displayName: "Dadra & Nagar Haveli and Daman & Diu",
          apiFilterValue: "dadra & nagar haveli; daman and diu",
        }
      : cfg);

  const states = reportConfigs.map((cfg) => {
    const sync = cfg.code === "DH"
      ? [statusMap.get("DN"), statusMap.get("DD")].filter(Boolean).sort((a, b) =>
          (a!.status === "running" ? 0 : 1) - (b!.status === "running" ? 0 : 1),
        )[0]
      : statusMap.get(cfg.code);
    const companyCount = companyCountMap.get(cfg.name) || 0;
    const businessCount = businessCountMap.get(cfg.name) || 0;
    const collegeCount = collegeCountMap.get(cfg.name) || 0;
    const dbCount = companyCount;
    const districts = [...(districtMap.get(cfg.name)?.values() || [])]
      .map(({ name, ...counts }) => ({ name, ...counts, total: counts.companies + counts.businesses + counts.colleges }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    return {
      code: cfg.code,
      name: cfg.name,
      displayName: cfg.displayName,
      type: cfg.type,
      apiFilterValue: cfg.apiFilterValue,
      enabled: cfg.enabled,
      dbCount,
      entityCounts: { companies: companyCount, businesses: businessCount, colleges: collegeCount },
      totalRecords: companyCount + businessCount + collegeCount,
      districts,
      districtsWithData: districts.length,
      syncStatus: sync?.status || (dbCount > 0 ? "completed" : "pending"),
      httpStatus: sync?.httpStatus ?? null,
      totalAvailable: sync?.totalAvailable ?? 0,
      lastOffset: sync?.lastOffset ?? 0,
      lastSuccessAt: sync?.lastSuccessAt ?? null,
      lastError: sync?.lastError ?? null,
    };
  });

  res.status(200).json({
    success: true,
    data: {
      totalStatesConfigured: states.length,
      statesWithData: states.filter((s) => s.totalRecords > 0).length,
      totals: {
        companies: states.reduce((sum, state) => sum + state.entityCounts.companies, 0),
        businesses: states.reduce((sum, state) => sum + state.entityCounts.businesses, 0),
        colleges: states.reduce((sum, state) => sum + state.entityCounts.colleges, 0),
        districtsWithData: states.reduce((sum, state) => sum + state.districtsWithData, 0),
      },
      states,
    },
  });
};

export const getAutomationStatus = async (_req: Request, res: Response) => {
  const [
    config,
    budget,
    tavilyUsage,
    searchProviders,
    providerHealth,
    backlog,
    dispatcherState,
    worker,
  ] = await Promise.all([
    getAutomationConfig(),
    getProviderBudgetSnapshot(),
    fetchTavilyAccountUsage(),
    getSearchProvidersComparison(),
    getAllProviderHealthStates(),
    getAutomationBacklogSummary(),
    getDispatcherRunState(),
    getWorkerHealthStatus(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      config,
      budget,
      tavilyUsage,
      searchProviders,
      providerHealth,
      backlog,
      dispatcher: {
        ...dispatcherState,
        intervalMs: ENRICHMENT_CONFIG.dispatcherIntervalMs,
      },
      worker,
    },
  });
};

export const updateAutomationSettings = async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    automationEnabled?: boolean;
    businessEnrichmentEnabled?: boolean;
    collegeEnrichmentEnabled?: boolean;
    websiteDiscoveryEnabled?: boolean;
    contactExtractionEnabled?: boolean;
    contactVerificationEnabled?: boolean;
    dailyCreditBudget?: number;
    monthlyCreditBudget?: number;
    dispatcherBatchSize?: number;
    concurrency?: number;
  };

  const config = await updateAutomationConfig(body);
  const budget = await getProviderBudgetSnapshot();

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "AUTOMATION_CONFIG_UPDATED",
    targetType: "system",
    targetId: "enrichment_automation",
    details: config,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Automatic enrichment ${config.automationEnabled ? "enabled" : "paused"}.`,
    data: { config, budget },
  });
};

export const triggerAutomationTick = async (_req: Request, res: Response) => {
  const result = await runEnrichmentDispatcherTick();
  res.status(202).json({
    success: true,
    message: result.ran
      ? `Dispatcher queued ${result.queuedCount} eligible record(s).`
      : `Dispatcher skipped (${result.reason || "unavailable"}).`,
    data: result,
  });
};

export const triggerEmailEnrichment = async (req: Request, res: Response) => {
  const { entityType, id: entityId } = validateEntityTypeAndId(req);
  const forceRefresh = Boolean((req.body as { forceRefresh?: boolean })?.forceRefresh);

  const result = await enrichBusinessEmail({
    entityType,
    entityId,
    forceRefresh,
  });

  res.status(result.status === "failed" ? 502 : 200).json({
    success: result.status !== "failed",
    message:
      result.status === "email_found"
        ? `Found ${result.emails.length} email(s) via ${result.source}.`
        : result.status === "email_not_found"
        ? "No public email found via Tavily or Hunter."
        : result.error || "Email enrichment failed.",
    data: result,
  });
};
