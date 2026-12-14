import type { Request, Response } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import {
  enrichColoradoSosBatch,
  enrichColoradoSosContacts,
  exportColoradoSosReadyCsv,
  listColoradoSosRecords,
  syncColoradoSosLive,
  updateColoradoSosLead,
} from "../services/coloradoSos.service";

export const getColoradoSosList = async (req: Request, res: Response) => {
  const data = await listColoradoSosRecords({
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

export const postColoradoSosSync = async (req: Request, res: Response) => {
  if (!process.env.COLORADO_SOS_APP_TOKEN?.trim()) {
    throw new ApiError(
      400,
      "COLORADO_SOS_APP_TOKEN is missing in Backend/.env.",
      "MISSING_API_KEY",
    );
  }
  const { limit, offset, q, city } = (req.body || {}) as {
    limit?: number;
    offset?: number;
    q?: string;
    city?: string;
  };
  const result = await syncColoradoSosLive({ limit, offset, q, city });
  res.status(200).json({
    success: true,
    message: `Colorado SOS sync completed (${result.added} added, ${result.updated} updated).`,
    data: result,
  });
};

export const postColoradoSosEnrichSingle = async (
  req: Request,
  res: Response,
) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid Colorado SOS record id.", "INVALID_ID");
  }
  const entity = await enrichColoradoSosContacts(id);
  res.status(200).json({
    success: true,
    message: "Colorado SOS contact enrichment completed.",
    data: { entity },
  });
};

export const postColoradoSosEnrichBatch = async (
  req: Request,
  res: Response,
) => {
  const limit = Number((req.body as { limit?: number })?.limit || 10);
  const result = await enrichColoradoSosBatch(limit);
  res.status(200).json({
    success: true,
    message: `Enriched ${result.enriched} of ${result.processed} Colorado SOS leads.`,
    data: result,
  });
};

export const patchColoradoSosLead = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid Colorado SOS record id.", "INVALID_ID");
  }
  const { crmStage, notes } = (req.body || {}) as {
    crmStage?: string;
    notes?: string;
  };
  const entity = await updateColoradoSosLead(id, { crmStage, notes });
  if (!entity) {
    throw new ApiError(404, "Colorado SOS record not found.", "NOT_FOUND");
  }
  res.status(200).json({
    success: true,
    message: "Colorado SOS lead updated.",
    data: { entity },
  });
};

export const downloadColoradoSosCsv = async (req: Request, res: Response) => {
  const csv = await exportColoradoSosReadyCsv({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="colorado-sos-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(csv);
};
