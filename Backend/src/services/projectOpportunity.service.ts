import { parse } from "csv-parse/sync";
import { ProjectOpportunity } from "../models/ProjectOpportunity";
import { OpportunitySettings } from "../models/OpportunitySettings";
import { normalizeOpportunityKey, scoreOpportunity } from "./opportunityScoring.service";

export type OpportunityPayload = {
  title?: string; description?: string; opportunityType?: "marketplace_project" | "business_prospect"; source?: "admin_manual" | "project_url" | "authorized_csv" | "public_business_info" | "synthetic_test";
  sourceName?: string; sourceUrl?: string; sourceRecordId?: string; clientName?: string; clientWebsite?: string; industry?: string; category?: string;
  technologies?: string[]; requiredSkills?: string[]; scope?: string; budget?: { min?: number; max?: number; currency?: string; period?: "fixed" | "hourly" | "monthly" | "unknown" };
  location?: string; postedAt?: string; deadlineAt?: string; permissionConfirmed?: boolean; permissionEvidence?: string; isTestData?: boolean;
};

function cleanList(value: unknown): string[] { return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean).slice(0, 50) : typeof value === "string" ? value.split(/[;,]/).map((item) => item.trim()).filter(Boolean).slice(0, 50) : []; }

export async function createOpportunity(payload: OpportunityPayload, adminId?: string) {
  const title = String(payload.title || "").trim();
  const description = String(payload.description || "").trim();
  const category = String(payload.category || "").trim();
  if (!title || !description || !category) throw new Error("Title, description and category are required.");
  const source = payload.source || (payload.sourceUrl ? "project_url" : "admin_manual");
  const isTestData = source === "synthetic_test" || payload.isTestData === true;
  const permissionStatus = isTestData ? "synthetic_test" : payload.permissionConfirmed ? "authorized" : "review_required";
  if (!isTestData && !payload.permissionConfirmed) throw new Error("Confirm that you are authorized to record and use these opportunity details.");
  if (!isTestData && !payload.permissionEvidence?.trim()) throw new Error("Permission evidence is required for every non-test opportunity.");
  if (payload.budget?.min !== undefined && payload.budget?.max !== undefined && payload.budget.min > payload.budget.max) throw new Error("Minimum budget cannot exceed maximum budget.");
  if (payload.sourceUrl) { const url = new URL(payload.sourceUrl); if (!["http:", "https:"].includes(url.protocol)) throw new Error("Source URL must use HTTP or HTTPS."); }
  const normalized = { ...payload, opportunityType: payload.opportunityType || "marketplace_project", title, description, category, technologies: cleanList(payload.technologies), requiredSkills: cleanList(payload.requiredSkills) };
  const baseKey = normalizeOpportunityKey({ title, sourceUrl: payload.sourceUrl, clientName: payload.clientName });
  const deduplicationKey = payload.sourceUrl ? baseKey : `${source}:${baseKey}`;
  const existing = await ProjectOpportunity.findOne({ deduplicationKey });
  if (existing) return { opportunity: existing, duplicate: true };
  const score = await scoreOpportunity(normalized);
  const opportunity = await ProjectOpportunity.create({ ...normalized, normalizedTitle: title.toLowerCase().replace(/\s+/g, " "), source, permissionStatus, isTestData, deduplicationKey, relevanceScore: score.relevanceScore, scoreBreakdown: score.scoreBreakdown, createdBy: adminId, updatedBy: adminId });
  return { opportunity, duplicate: false };
}

export async function listOpportunities(params: { q?: string; reviewStatus?: string; salesStage?: string; opportunityType?: string; category?: string; minScore?: number; page?: number; pageSize?: number }) {
  const page = Math.max(1, params.page || 1); const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
  const filter: Record<string, unknown> = {};
  if (params.q?.trim()) { const escaped = params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); filter.$or = [{ title: new RegExp(escaped, "i") }, { description: new RegExp(escaped, "i") }, { clientName: new RegExp(escaped, "i") }, { technologies: new RegExp(escaped, "i") }]; }
  if (params.reviewStatus) filter.reviewStatus = params.reviewStatus;
  if (params.salesStage) filter.salesStage = params.salesStage;
  if (params.opportunityType) filter.opportunityType = params.opportunityType;
  if (params.category) filter.category = new RegExp(params.category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (typeof params.minScore === "number" && Number.isFinite(params.minScore)) filter.relevanceScore = { $gte: params.minScore };
  const [items, total] = await Promise.all([ProjectOpportunity.find(filter).sort({ relevanceScore: -1, createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(), ProjectOpportunity.countDocuments(filter)]);
  return { items, pagination: { page, pageSize, total } };
}

export async function reviewOpportunity(id: string, status: "qualified" | "rejected", note: string, adminId?: string) {
  const opportunity = await ProjectOpportunity.findByIdAndUpdate(id, { $set: { reviewStatus: status, reviewNote: note, reviewedBy: adminId, reviewedAt: new Date(), updatedBy: adminId } }, { new: true, runValidators: true });
  return opportunity;
}

export async function updateOpportunitySales(id: string, input: { salesStage?: string; salesNotes?: string; nextFollowUpAt?: string; salesOwner?: string }, adminId?: string) {
  const allowed = ["new", "contacted", "meeting", "proposal", "won", "lost"];
  if (input.salesStage && !allowed.includes(input.salesStage)) throw new Error("Invalid sales pipeline stage.");
  const update: Record<string, unknown> = { updatedBy: adminId };
  if (input.salesStage) update.salesStage = input.salesStage;
  if (input.salesNotes !== undefined) update.salesNotes = input.salesNotes.slice(0, 5000);
  if (input.nextFollowUpAt !== undefined) update.nextFollowUpAt = input.nextFollowUpAt ? new Date(input.nextFollowUpAt) : null;
  if (input.salesOwner !== undefined) update.salesOwner = input.salesOwner || null;
  return ProjectOpportunity.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
}

export async function recalculateOpportunityScores() {
  const settings = await OpportunitySettings.findOne({ key: "aeterna_capabilities" });
  if (!settings) return { updated: 0 };
  const records = await ProjectOpportunity.find({ reviewStatus: { $ne: "rejected" } });
  for (const record of records) {
    const score = await scoreOpportunity(record.toObject());
    record.relevanceScore = score.relevanceScore;
    record.scoreBreakdown = score.scoreBreakdown as never;
    record.scoreVersion = 1;
    await record.save();
  }
  return { updated: records.length };
}

export async function importOpportunityCsv(csvText: string, adminId?: string) {
  if (!csvText.trim() || csvText.length > 750_000) throw new Error("CSV must contain data and be smaller than 750 KB so it fits the API request limit.");
  const rows = parse(csvText, { columns: true, skip_empty_lines: true, trim: true, bom: true, relax_column_count: false }) as Record<string, string>[];
  if (rows.length > 1000) throw new Error("A maximum of 1,000 opportunities can be imported per CSV.");
  const results = { created: 0, duplicates: 0, failed: 0, errors: [] as string[] };
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      const result = await createOpportunity({ title: row.title, description: row.description, opportunityType: (row.opportunityType as OpportunityPayload["opportunityType"]) || "marketplace_project", source: "authorized_csv", sourceName: row.sourceName || "Authorized CSV import", sourceUrl: row.sourceUrl || undefined, clientName: row.clientName, clientWebsite: row.clientWebsite, industry: row.industry, category: row.category, technologies: cleanList(row.technologies), requiredSkills: cleanList(row.requiredSkills), scope: row.scope, budget: { min: row.budgetMin ? Number(row.budgetMin) : undefined, max: row.budgetMax ? Number(row.budgetMax) : undefined, currency: row.currency || "INR", period: (row.budgetPeriod as NonNullable<OpportunityPayload["budget"]>["period"]) || "unknown" }, location: row.location, permissionConfirmed: ["true", "yes", "1"].includes((row.permissionConfirmed || "").toLowerCase()), permissionEvidence: row.permissionEvidence }, adminId);
      if (result.duplicate) results.duplicates += 1; else results.created += 1;
    } catch (error) { results.failed += 1; results.errors.push(`Row ${index + 2}: ${error instanceof Error ? error.message : "Invalid row"}`); }
  }
  return results;
}