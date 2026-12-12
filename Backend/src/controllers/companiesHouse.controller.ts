import type { Request, Response } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import {
  enrichCompaniesHouseBatch,
  enrichCompaniesHouseContacts,
  exportCompaniesHouseReadyCsv,
  listCompaniesHouseRecords,
  syncCompaniesHouseLive,
  updateCompaniesHouseLead,
} from "../services/companiesHouse.service";

export const getCompaniesHouseList = async (req: Request, res: Response) => {
  const data = await listCompaniesHouseRecords({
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

export const postCompaniesHouseSync = async (req: Request, res: Response) => {
  if (!process.env.COMPANIES_HOUSE_API_KEY?.trim()) {
    throw new ApiError(
      400,
      "COMPANIES_HOUSE_API_KEY is missing in Backend/.env.",
      "MISSING_API_KEY",
    );
  }
  const { size, startIndex, query, location, companyStatus } = (req.body ||
    {}) as {
    size?: number;
    startIndex?: number;
    query?: string;
    location?: string;
    companyStatus?: string;
  };

  const result = await syncCompaniesHouseLive({
    size,
    startIndex,
    query,
    location,
    companyStatus,
  });

  res.status(200).json({
    success: true,
    message: `Companies House sync completed (${result.added} added, ${result.updated} updated).`,
    data: result,
  });
};

export const postCompaniesHouseEnrichSingle = async (
  req: Request,
  res: Response,
) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid Companies House record id.", "INVALID_ID");
  }
  const company = await enrichCompaniesHouseContacts(id);
  res.status(200).json({
    success: true,
    message: "Companies House contact enrichment completed.",
    data: { company },
  });
};

export const postCompaniesHouseEnrichBatch = async (
  req: Request,
  res: Response,
) => {
  const limit = Number((req.body as { limit?: number })?.limit || 10);
  const result = await enrichCompaniesHouseBatch(limit);
  res.status(200).json({
    success: true,
    message: `Enriched ${result.enriched} of ${result.processed} Companies House leads.`,
    data: result,
  });
};

export const patchCompaniesHouseLead = async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid Companies House record id.", "INVALID_ID");
  }
  const { crmStage, notes } = (req.body || {}) as {
    crmStage?: string;
    notes?: string;
  };
  const company = await updateCompaniesHouseLead(id, { crmStage, notes });
  if (!company) {
    throw new ApiError(404, "Companies House record not found.", "NOT_FOUND");
  }
  res.status(200).json({
    success: true,
    message: "Companies House lead updated.",
    data: { company },
  });
};

export const downloadCompaniesHouseCsv = async (
  req: Request,
  res: Response,
) => {
  const csv = await exportCompaniesHouseReadyCsv({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    location:
      typeof req.query.location === "string" ? req.query.location : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="companies-house-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(csv);
};
