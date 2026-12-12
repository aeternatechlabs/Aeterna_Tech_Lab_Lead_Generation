import type { Request, Response } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import {
  enrichSamGovBatch,
  enrichSamGovContacts,
  exportSamGovReadyCsv,
  listSamGovRecords,
  syncSamGovLive,
  updateSamGovLead,
} from "../services/samGov.service";

export const getSamGovList = async (req: Request, res: Response) => {
  const data = await listSamGovRecords({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    quickFilter:
      typeof req.query.quickFilter === "string"
        ? req.query.quickFilter
        : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
  });

  res.status(200).json({ success: true, data });
};

export const postSamGovSync = async (req: Request, res: Response) => {
  if (!process.env.SAM_GOV_API_KEY?.trim()) {
    throw new ApiError(
      400,
      "SAM_GOV_API_KEY is missing in Backend/.env.",
      "MISSING_API_KEY",
    );
  }

  const { pages, startPage, q, state } = (req.body || {}) as {
    pages?: number;
    startPage?: number;
    q?: string;
    state?: string;
  };

  const result = await syncSamGovLive({ pages, startPage, q, state });
  res.status(200).json({
    success: true,
    message: `SAM.gov sync completed (${result.added} added, ${result.updated} updated).`,
    data: result,
  });
};

export const postSamGovEnrichSingle = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid SAM.gov record id.", "INVALID_ID");
  }
  const entity = await enrichSamGovContacts(id);
  res.status(200).json({
    success: true,
    message: "SAM.gov contact enrichment completed.",
    data: { entity },
  });
};

export const postSamGovEnrichBatch = async (req: Request, res: Response) => {
  const limit = Number((req.body as { limit?: number })?.limit || 10);
  const result = await enrichSamGovBatch(limit);
  res.status(200).json({
    success: true,
    message: `Enriched ${result.enriched} of ${result.processed} SAM.gov leads.`,
    data: result,
  });
};

export const patchSamGovLead = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid SAM.gov record id.", "INVALID_ID");
  }
  const { crmStage, notes } = (req.body || {}) as {
    crmStage?: string;
    notes?: string;
  };
  const entity = await updateSamGovLead(id, { crmStage, notes });
  if (!entity) {
    throw new ApiError(404, "SAM.gov record not found.", "NOT_FOUND");
  }
  res.status(200).json({
    success: true,
    message: "SAM.gov lead updated.",
    data: { entity },
  });
};

export const downloadSamGovCsv = async (req: Request, res: Response) => {
  const csv = await exportSamGovReadyCsv({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="sam-gov-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(csv);
};
