import type { Request, Response } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import {
  enrichTenderbBatch,
  enrichTenderbContacts,
  exportTenderbReadyCsv,
  listTenderbRecords,
  syncTenderbLive,
  updateTenderbLead,
} from "../services/tenderb.service";

export const getTenderbList = async (req: Request, res: Response) => {
  const data = await listTenderbRecords({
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

export const postTenderbSync = async (req: Request, res: Response) => {
  if (!process.env.TENDERB_API_KEY?.trim()) {
    throw new ApiError(
      400,
      "TENDERB_API_KEY is missing in Backend/.env.",
      "MISSING_API_KEY",
    );
  }
  const { limit, offset, keyword, country } = (req.body || {}) as {
    limit?: number;
    offset?: number;
    keyword?: string;
    country?: string;
  };
  const result = await syncTenderbLive({ limit, offset, keyword, country });
  res.status(200).json({
    success: true,
    message: `TenderB sync completed (${result.added} added, ${result.updated} updated).`,
    data: result,
  });
};

export const postTenderbEnrichSingle = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid TenderB record id.", "INVALID_ID");
  }
  const tender = await enrichTenderbContacts(id);
  res.status(200).json({
    success: true,
    message: "TenderB contact enrichment completed.",
    data: { tender },
  });
};

export const postTenderbEnrichBatch = async (req: Request, res: Response) => {
  const limit = Number((req.body as { limit?: number })?.limit || 10);
  const result = await enrichTenderbBatch(limit);
  res.status(200).json({
    success: true,
    message: `Enriched ${result.enriched} of ${result.processed} TenderB leads.`,
    data: result,
  });
};

export const patchTenderbLead = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid TenderB record id.", "INVALID_ID");
  }
  const { crmStage, notes } = (req.body || {}) as {
    crmStage?: string;
    notes?: string;
  };
  const tender = await updateTenderbLead(id, { crmStage, notes });
  if (!tender) {
    throw new ApiError(404, "TenderB record not found.", "NOT_FOUND");
  }
  res.status(200).json({
    success: true,
    message: "TenderB lead updated.",
    data: { tender },
  });
};

export const downloadTenderbCsv = async (req: Request, res: Response) => {
  const csv = await exportTenderbReadyCsv({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="tenderb-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(csv);
};
