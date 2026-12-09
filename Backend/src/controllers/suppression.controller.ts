import type { Request, Response } from "express";
import { SuppressionEntry } from "../models/SuppressionEntry";
import { Contact } from "../models/Contact";
import { AuditLog } from "../models/AuditLog";
import { ApiError } from "../utils/ApiError";

export const listSuppressionEntries = async (_req: Request, res: Response) => {
  const entries = await SuppressionEntry.find()
    .sort({ requestedAt: -1 })
    .limit(200)
    .lean();

  res.status(200).json({
    success: true,
    count: entries.length,
    data: { entries },
  });
};

export const addSuppressionEntry = async (req: Request, res: Response) => {
  const { identifierType, identifierValue, reason, notes } = (req.body ||
    {}) as {
    identifierType?: "email" | "phone" | "domain" | "entity";
    identifierValue?: string;
    reason?: string;
    notes?: string;
  };

  if (
    !identifierType ||
    !["email", "phone", "domain", "entity"].includes(identifierType) ||
    !identifierValue?.trim() ||
    !reason?.trim()
  ) {
    throw new ApiError(
      400,
      "Provide identifierType (email|phone|domain|entity), identifierValue, and reason.",
      "INVALID_SUPPRESSION_INPUT",
    );
  }

  const normalizedVal = identifierValue.trim().toLowerCase();

  const entry = await SuppressionEntry.findOneAndUpdate(
    { identifierType, identifierValue: normalizedVal },
    {
      $set: {
        reason: reason.trim(),
        notes: notes?.trim(),
        requestedAt: new Date(),
        recordedBy: req.admin?.id,
      },
    },
    { upsert: true, new: true },
  );

  // Mark matching stored contacts as suppressed immediately
  if (identifierType === "email") {
    await Contact.updateMany(
      { email: normalizedVal },
      { $set: { enrichmentStatus: "suppressed" } },
    );
  } else if (identifierType === "phone") {
    await Contact.updateMany(
      { phone: normalizedVal },
      { $set: { enrichmentStatus: "suppressed" } },
    );
  }

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "SUPPRESSION_ADDED",
    targetType: identifierType,
    targetId: normalizedVal,
    details: { reason: reason.trim() },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: "Suppression entry recorded.",
    data: { entry },
  });
};

export const removeSuppressionEntry = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid suppression ID.", "INVALID_ID");
  }

  const deleted = await SuppressionEntry.findByIdAndDelete(id);
  if (!deleted) {
    throw new ApiError(404, "Suppression entry not found.", "NOT_FOUND");
  }

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "SUPPRESSION_REMOVED",
    targetType: deleted.identifierType,
    targetId: deleted.identifierValue,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: "Suppression entry removed.",
  });
};
