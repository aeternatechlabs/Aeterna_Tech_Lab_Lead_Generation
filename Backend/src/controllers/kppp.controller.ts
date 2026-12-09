import type { Request, Response } from "express";
import { kpppSyncQueue } from "../queues/ingestionQueues";
import { registerKpppSchedulers } from "../queues/kpppSchedulerHelper";
import type { KpppCategory } from "../models/KpppTender";
import type { KpppSearchStatus } from "../integrations/kppp.connector";
import {
  enrichKpppBatchContacts,
  enrichKpppTenderContacts,
  exportKpppCsv,
  getKpppCsvTemplate,
  getKpppStatusAndMetrics,
  getKpppTenderById,
  importKpppCsv,
  listKpppTenders,
  syncKpppTenders,
  updateKpppConfig,
  updateKpppTenderLead,
} from "../services/kppp.service";
import { ApiError } from "../utils/ApiError";

export const getKpppStatus = async (req: Request, res: Response) => {
  const probe = String(req.query.probe ?? "false") === "true";
  const data = await getKpppStatusAndMetrics(probe);
  res.status(200).json({ success: true, data });
};

export const patchKpppConfig = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }
  const updated = await updateKpppConfig(
    (req.body || {}) as Record<string, unknown>,
    req.admin.id,
  );
  await registerKpppSchedulers().catch(() => undefined);
  res.status(200).json({
    success: true,
    message: "KPPP configuration updated.",
    data: { config: updated },
  });
};

export const triggerKpppManualSync = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }
  const body = (req.body || {}) as {
    categories?: KpppCategory[];
    statuses?: KpppSearchStatus[];
    maxPages?: number;
    async?: boolean;
  };

  if (body.async) {
    const job = await kpppSyncQueue.add("manual-kppp-sync", {
      triggerType: "manual",
      triggeredBy: req.admin.id,
      mode: "full",
      categories: body.categories,
      maxPages: body.maxPages ?? 5,
    });
    res.status(202).json({
      success: true,
      message: "KPPP sync job queued.",
      data: { queuedJobId: String(job.id || "") },
    });
    return;
  }

  const result = await syncKpppTenders({
    categories: body.categories,
    statuses: body.statuses?.length ? body.statuses : ["PUBLISHED"],
    maxPages: Math.min(20, Math.max(1, Number(body.maxPages ?? 2))),
    triggerType: "manual",
    triggeredBy: req.admin.id,
    forceIfPaused: true,
  });

  res.status(200).json({
    success: true,
    message: result.skipped
      ? result.reason || "KPPP sync skipped."
      : `KPPP sync completed: ${result.counts.added} added, ${result.counts.updated} updated, ${result.counts.skipped} unchanged.`,
    data: result,
  });
};

export const getKpppTenders = async (req: Request, res: Response) => {
  const result = await listKpppTenders(req.query as Record<string, unknown>);
  res.status(200).json({ success: true, data: result });
};

export const getKpppTenderDetail = async (req: Request, res: Response) => {
  const tender = await getKpppTenderById(String(req.params.id || ""));
  res.status(200).json({ success: true, data: { tender } });
};

export const patchKpppTenderLead = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }
  const tender = await updateKpppTenderLead(
    String(req.params.id || ""),
    (req.body || {}) as Record<string, unknown>,
    { id: req.admin.id, name: req.admin.name },
  );
  res.status(200).json({
    success: true,
    message: "KPPP tender lead details updated.",
    data: { tender },
  });
};

export const downloadKpppCsv = async (req: Request, res: Response) => {
  const csv = await exportKpppCsv(req.query as Record<string, unknown>);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="kppp-tenders-${new Date().toISOString().slice(0, 10)}.csv"`,
  );
  res.status(200).send(csv);
};

export const downloadKpppCsvTemplate = async (_req: Request, res: Response) => {
  const csv = getKpppCsvTemplate();
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="kppp-import-template.csv"',
  );
  res.status(200).send(csv);
};

export const postKpppCsvImport = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }
  const body = (req.body || {}) as {
    csvText?: string;
    dryRun?: boolean;
    sourceName?: string;
    permissionConfirmed?: boolean;
  };
  const result = await importKpppCsv({
    csvText: String(body.csvText ?? ""),
    dryRun: Boolean(body.dryRun),
    sourceName: body.sourceName,
    permissionConfirmed: Boolean(body.permissionConfirmed),
    admin: { id: req.admin.id, name: req.admin.name },
  });

  res.status(result.dryRun ? 200 : 201).json({
    success: true,
    message: result.dryRun
      ? `Preview ready: ${result.validRows} valid row(s), ${result.failed} error(s).`
      : `CSV imported: ${result.created} created, ${result.updated} updated, ${result.failed} failed.`,
    data: result,
  });
};

export const enrichKpppContactsHandler = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }
  const result = await enrichKpppTenderContacts(String(req.params.id || ""), {
    id: req.admin.id,
    name: req.admin.name,
  });
  res.status(200).json({
    success: true,
    message: result.found
      ? "Official department contacts updated."
      : "No public email or phone found for this department.",
    data: result,
  });
};

export const enrichKpppBatchHandler = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }
  const limit = Number((req.body as { limit?: number })?.limit ?? 10);
  const result = await enrichKpppBatchContacts(limit, {
    id: req.admin.id,
    name: req.admin.name,
  });
  res.status(200).json({
    success: true,
    message: `Checked ${result.processed} tenders; found contacts for ${result.enrichedCount}.`,
    data: result,
  });
};
