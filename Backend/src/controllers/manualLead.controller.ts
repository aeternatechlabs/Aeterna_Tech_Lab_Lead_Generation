import type { Request, Response } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import {
  createManualLead,
  deleteManualLead,
  enrichManualLeadBatch,
  enrichManualLeadContacts,
  exportManualLeadsCsv,
  getManualLeadsCsvTemplate,
  importManualLeadsCsv,
  listManualLeads,
  updateManualLead,
} from "../services/manualLead.service";

export const getManualLeadsList = async (req: Request, res: Response) => {
  const data = await listManualLeads({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    quickFilter:
      typeof req.query.quickFilter === "string"
        ? req.query.quickFilter
        : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
  });

  res.status(200).json({ success: true, data });
};

export const postManualLead = async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const companyName = String(body.companyName || "").trim();
  if (!companyName) {
    throw new ApiError(400, "Company name is required.", "INVALID_INPUT");
  }

  const entity = await createManualLead({
    companyName,
    contactName: body.contactName ? String(body.contactName) : undefined,
    registrationNumber: body.registrationNumber
      ? String(body.registrationNumber)
      : undefined,
    location: body.location ? String(body.location) : undefined,
    industry: body.industry ? String(body.industry) : undefined,
    website: body.website ? String(body.website) : undefined,
    contactEmail: body.contactEmail ? String(body.contactEmail) : undefined,
    contactPhone: body.contactPhone ? String(body.contactPhone) : undefined,
    crmStage: body.crmStage ? String(body.crmStage) : undefined,
    notes: body.notes ? String(body.notes) : undefined,
    source: "manual_form",
    createdBy: req.admin?.email || req.admin?.id,
  });

  res.status(201).json({
    success: true,
    message: "Manual lead added.",
    data: { entity },
  });
};

export const postManualLeadsImportCsv = async (req: Request, res: Response) => {
  const { csv } = (req.body || {}) as { csv?: string };
  if (!csv || !String(csv).trim()) {
    throw new ApiError(400, "CSV content is required.", "EMPTY_CSV");
  }

  try {
    const result = await importManualLeadsCsv(
      String(csv),
      req.admin?.email || req.admin?.id,
    );
    res.status(200).json({
      success: true,
      message: `Imported ${result.added} lead(s) (${result.skipped} duplicate skipped, ${result.failed} failed).`,
      data: result,
    });
  } catch (err) {
    throw new ApiError(
      400,
      err instanceof Error ? err.message : "Failed to parse CSV.",
      "INVALID_CSV",
    );
  }
};

export const patchManualLead = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid manual lead id.", "INVALID_ID");
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const entity = await updateManualLead(id, {
    companyName:
      body.companyName !== undefined ? String(body.companyName) : undefined,
    contactName:
      body.contactName !== undefined ? String(body.contactName) : undefined,
    registrationNumber:
      body.registrationNumber !== undefined
        ? String(body.registrationNumber)
        : undefined,
    location: body.location !== undefined ? String(body.location) : undefined,
    industry: body.industry !== undefined ? String(body.industry) : undefined,
    website: body.website !== undefined ? String(body.website) : undefined,
    contactEmail:
      body.contactEmail !== undefined ? String(body.contactEmail) : undefined,
    contactPhone:
      body.contactPhone !== undefined ? String(body.contactPhone) : undefined,
    crmStage: body.crmStage !== undefined ? String(body.crmStage) : undefined,
    notes: body.notes !== undefined ? String(body.notes) : undefined,
  });

  if (!entity) {
    throw new ApiError(404, "Manual lead not found.", "NOT_FOUND");
  }

  res.status(200).json({
    success: true,
    message: "Manual lead updated.",
    data: { entity },
  });
};

export const removeManualLead = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid manual lead id.", "INVALID_ID");
  }

  const deleted = await deleteManualLead(id);
  if (!deleted) {
    throw new ApiError(404, "Manual lead not found.", "NOT_FOUND");
  }

  res.status(200).json({
    success: true,
    message: "Manual lead deleted.",
  });
};

export const postManualLeadEnrichSingle = async (
  req: Request,
  res: Response,
) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid manual lead id.", "INVALID_ID");
  }

  const entity = await enrichManualLeadContacts(id);
  res.status(200).json({
    success: true,
    message: "Manual lead contact enrichment completed.",
    data: { entity },
  });
};

export const postManualLeadEnrichBatch = async (
  req: Request,
  res: Response,
) => {
  const limit = Number((req.body as { limit?: number })?.limit || 10);
  const result = await enrichManualLeadBatch(limit);
  res.status(200).json({
    success: true,
    message: `Enriched ${result.enriched} of ${result.processed} manual leads.`,
    data: result,
  });
};

export const downloadManualLeadsCsv = async (req: Request, res: Response) => {
  const csv = await exportManualLeadsCsv({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    quickFilter:
      typeof req.query.quickFilter === "string"
        ? req.query.quickFilter
        : undefined,
  });

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="manual-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(csv);
};

export const downloadManualLeadsTemplate = async (
  _req: Request,
  res: Response,
) => {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="manual-leads-template.csv"',
  );
  res.status(200).send(getManualLeadsCsvTemplate());
};
