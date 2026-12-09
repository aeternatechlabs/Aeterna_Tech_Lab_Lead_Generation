import type { Request, Response } from "express";
import mongoose from "mongoose";
import { AuditLog } from "../models/AuditLog";
import { OpportunitySettings } from "../models/OpportunitySettings";
import { ProjectOpportunity } from "../models/ProjectOpportunity";
import { getOrCreateOpportunitySettings } from "../services/opportunitySettings.service";
import { getConnectorReadiness, updateConnectorReadiness } from "../services/opportunityConnector.service";
import { createOpportunity, importOpportunityCsv, listOpportunities, recalculateOpportunityScores, reviewOpportunity, updateOpportunitySales } from "../services/projectOpportunity.service";
import { scoreOpportunity } from "../services/opportunityScoring.service";
import { ApiError } from "../utils/ApiError";

const adminId = (req: Request) => req.admin?.id;
const objectId = (id: string) => mongoose.isValidObjectId(id);
const routeParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] || "" : value || "";
const audit = async (req: Request, action: string, targetType: string, targetId: string, details: unknown) => AuditLog.create({ actorId: adminId(req), action, targetType, targetId, details, ipAddress: req.ip });

export const getOpportunityDashboard = async (_req: Request, res: Response) => {
  const [total, pending, qualified, rejected, pipeline, top] = await Promise.all([
    ProjectOpportunity.countDocuments(), ProjectOpportunity.countDocuments({ reviewStatus: "pending" }), ProjectOpportunity.countDocuments({ reviewStatus: "qualified" }), ProjectOpportunity.countDocuments({ reviewStatus: "rejected" }),
    ProjectOpportunity.aggregate([{ $group: { _id: "$salesStage", count: { $sum: 1 } } }]),
    ProjectOpportunity.find({ reviewStatus: { $ne: "rejected" } }).sort({ relevanceScore: -1 }).limit(5).select("title relevanceScore category salesStage reviewStatus isTestData").lean(),
  ]);
  res.json({ success: true, data: { total, pending, qualified, rejected, pipeline: Object.fromEntries(pipeline.map((item) => [item._id, item.count])), top, externalIntegration: "pending" } });
};

export const listProjectOpportunities = async (req: Request, res: Response) => {
  const result = await listOpportunities({ q: String(req.query.q || ""), reviewStatus: String(req.query.reviewStatus || "") || undefined, salesStage: String(req.query.salesStage || "") || undefined, opportunityType: String(req.query.opportunityType || "") || undefined, category: String(req.query.category || "") || undefined, minScore: req.query.minScore === undefined ? undefined : Number(req.query.minScore), page: Number(req.query.page || 1), pageSize: Number(req.query.pageSize || 20) });
  res.json({ success: true, data: result });
};

export const submitProjectOpportunity = async (req: Request, res: Response) => {
  try {
    const result = await createOpportunity(req.body || {}, adminId(req));
    if (!result.duplicate) await audit(req, "opportunity.created", "ProjectOpportunity", String(result.opportunity._id), { source: result.opportunity.source, permissionStatus: result.opportunity.permissionStatus });
    res.status(result.duplicate ? 200 : 201).json({ success: true, data: result });
  } catch (error) { throw new ApiError(400, error instanceof Error ? error.message : "Unable to create opportunity.", "OPPORTUNITY_CREATE_FAILED"); }
};

export const getProjectOpportunity = async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  if (!objectId(id)) throw new ApiError(400, "Invalid opportunity ID.", "INVALID_OPPORTUNITY_ID");
  const opportunity = await ProjectOpportunity.findById(id).lean();
  if (!opportunity) throw new ApiError(404, "Opportunity not found.", "OPPORTUNITY_NOT_FOUND");
  res.json({ success: true, data: { opportunity } });
};

export const reviewProjectOpportunity = async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  if (!objectId(id)) throw new ApiError(400, "Invalid opportunity ID.", "INVALID_OPPORTUNITY_ID");
  if (!["qualified", "rejected"].includes(req.body?.status)) throw new ApiError(400, "Status must be qualified or rejected.", "INVALID_REVIEW_STATUS");
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 2000) : "";
  const opportunity = await reviewOpportunity(id, req.body.status, note, adminId(req));
  if (!opportunity) throw new ApiError(404, "Opportunity not found.", "OPPORTUNITY_NOT_FOUND");
  await audit(req, `opportunity.${req.body.status}`, "ProjectOpportunity", id, { note });
  res.json({ success: true, data: { opportunity } });
};

export const updateProjectOpportunitySales = async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  if (!objectId(id)) throw new ApiError(400, "Invalid opportunity ID.", "INVALID_OPPORTUNITY_ID");
  try {
    const opportunity = await updateOpportunitySales(id, req.body || {}, adminId(req));
    if (!opportunity) throw new ApiError(404, "Opportunity not found.", "OPPORTUNITY_NOT_FOUND");
    await audit(req, "opportunity.pipeline_updated", "ProjectOpportunity", id, req.body);
    res.json({ success: true, data: { opportunity } });
  } catch (error) { if (error instanceof ApiError) throw error; throw new ApiError(400, error instanceof Error ? error.message : "Unable to update pipeline.", "INVALID_PIPELINE_UPDATE"); }
};

export const importProjectOpportunityCsv = async (req: Request, res: Response) => {
  if (typeof req.body?.csvText !== "string") throw new ApiError(400, "csvText is required.", "CSV_REQUIRED");
  try { const result = await importOpportunityCsv(req.body.csvText, adminId(req)); await audit(req, "opportunity.csv_imported", "ProjectOpportunity", "batch", result); res.json({ success: true, data: result }); }
  catch (error) { throw new ApiError(400, error instanceof Error ? error.message : "CSV import failed.", "CSV_IMPORT_FAILED"); }
};

export const getOpportunityCapabilities = async (_req: Request, res: Response) => {
  const settings = await getOrCreateOpportunitySettings();
  res.json({ success: true, data: { settings } });
};

export const updateOpportunityCapabilities = async (req: Request, res: Response) => {
  const allowed = ["companyName", "capabilities", "preferredCategories", "preferredProjectTypes", "minimumBudget", "targetBudget", "maximumTeamSize", "scopeKeywords", "excludedKeywords"];
  const patch: Record<string, unknown> = {};
  for (const key of allowed) if (req.body?.[key] !== undefined) patch[key] = req.body[key];
  if (Object.keys(patch).length === 0) throw new ApiError(400, "Provide at least one capability setting.", "EMPTY_SETTINGS");
  if (patch.minimumBudget !== undefined && (!Number.isFinite(Number(patch.minimumBudget)) || Number(patch.minimumBudget) < 0)) throw new ApiError(400, "minimumBudget must be a non-negative number.", "INVALID_BUDGET");
  const settings = await OpportunitySettings.findOneAndUpdate({ key: "aeterna_capabilities" }, { $set: { ...patch, updatedBy: adminId(req) } }, { new: true, upsert: true, runValidators: true });
  const scoring = await recalculateOpportunityScores();
  await audit(req, "opportunity.capabilities_updated", "OpportunitySettings", String(settings._id), { changedFields: Object.keys(patch), rescored: scoring.updated });
  res.json({ success: true, data: { settings, rescored: scoring.updated } });
};

export const previewOpportunityScore = async (req: Request, res: Response) => {
  if (!req.body?.title || !req.body?.description || !req.body?.category) throw new ApiError(400, "Title, description and category are required.", "INVALID_SCORE_INPUT");
  res.json({ success: true, data: await scoreOpportunity(req.body) });
};

export const listOpportunityConnectors = async (_req: Request, res: Response) => res.json({ success: true, data: { connectors: await getConnectorReadiness() } });

export const updateOpportunityConnector = async (req: Request, res: Response) => {
  try {
    const code = routeParam(req.params.code);
    const connector = await updateConnectorReadiness(code, { ...req.body, adminId: adminId(req) });
    if (!connector) throw new ApiError(404, "Connector not found.", "CONNECTOR_NOT_FOUND");
    await audit(req, "opportunity.connector_readiness_updated", "OpportunityConnector", code, { status: connector.status, explicitlyEnabled: connector.explicitlyEnabled });
    res.json({ success: true, data: { connector: (await getConnectorReadiness()).find((item) => item.code === code) } });
  } catch (error) { if (error instanceof ApiError) throw error; throw new ApiError(400, error instanceof Error ? error.message : "Connector update failed.", "CONNECTOR_UPDATE_FAILED"); }
};

export const triggerOpportunityCollection = async (_req: Request, res: Response) => {
  const connectors = await getConnectorReadiness();
  const ready = connectors.filter((connector) => connector.canCollect);
  if (!ready.length) { res.status(409).json({ success: false, message: "No approved opportunity connector is configured. Manual submissions and CSV imports remain available.", code: "NO_APPROVED_CONNECTOR", data: { queued: 0, connectors } }); return; }
  res.status(501).json({ success: false, message: "Connector collection adapter is not implemented yet. No external requests were made.", code: "CONNECTOR_ADAPTER_PENDING", data: { queued: 0, readyConnectors: ready.map((item) => item.code) } });
};