import type { Request, Response } from "express";
import mongoose from "mongoose";
import { JobPosition } from "../models/JobPosition";
import { JobApplication } from "../models/JobApplication";
import { AuditLog } from "../models/AuditLog";
import { EmailMessage } from "../models/EmailMessage";
import { ApiError } from "../utils/ApiError";
import {
  buildProfessionalEmailHtml,
  getResendFromAddress,
  isResendConfigured,
  sendEmailWithResend,
} from "../integrations/resend.client";
import {
  isPositionPubliclyOpen,
  sanitizePublicPosition,
  validateApplicationPayload,
  validateJobPositionPayload,
  validateJobStatus,
} from "../validators/career.validator";

function assertValidObjectId(id: unknown, label = "ID"): string {
  const value = String(id ?? "").trim();
  if (!mongoose.isValidObjectId(value)) {
    throw new ApiError(400, `Invalid ${label}.`, "INVALID_ID");
  }
  return value;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------
// Public endpoints (no authentication; strictly Published & non-expired)
// ---------------------------------------------------------------------------

export const listPublicCareers = async (_req: Request, res: Response) => {
  const now = new Date();
  const docs = await JobPosition.find({
    status: "Published",
    $or: [
      { applicationDeadline: null },
      { applicationDeadline: { $exists: false } },
      { applicationDeadline: { $gte: now } },
    ],
  })
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: {
      positions: docs.map((doc) => sanitizePublicPosition(doc as never)),
    },
  });
};

export const getPublicCareer = async (req: Request, res: Response) => {
  const id = assertValidObjectId(req.params.id, "job position ID");
  const doc = await JobPosition.findById(id).lean();
  if (!doc || !isPositionPubliclyOpen(doc as never)) {
    throw new ApiError(404, "Job position not found.", "JOB_NOT_FOUND");
  }

  res.status(200).json({
    success: true,
    data: {
      position: sanitizePublicPosition(doc as never),
    },
  });
};

export const applyToCareer = async (req: Request, res: Response) => {
  const id = assertValidObjectId(req.params.id, "job position ID");
  const position = await JobPosition.findById(id).lean();
  if (!position) {
    throw new ApiError(404, "Job position not found.", "JOB_NOT_FOUND");
  }
  if (!isPositionPubliclyOpen(position as never)) {
    throw new ApiError(
      400,
      "This position is no longer accepting applications.",
      "POSITION_CLOSED",
    );
  }

  const input = validateApplicationPayload((req.body || {}) as Record<string, unknown>);
  const created = await JobApplication.create({
    jobPositionId: position._id,
    positionTitle: (position as { title: string }).title,
    department: (position as { department?: string }).department || "",
    ...input,
  });

  res.status(201).json({
    success: true,
    message: `Application submitted for ${(position as { title: string }).title}.`,
    data: {
      application: {
        id: String(created._id),
        jobPositionId: String(created.jobPositionId),
        positionTitle: created.positionTitle,
        name: created.name,
        email: created.email,
        phone: created.phone,
        resumeFileName: created.resumeFileName,
        resumeFileSizeKb: created.resumeFileSizeKb,
        resumeMimeType: created.resumeMimeType,
        hasResumeFile: Boolean(created.resumeMimeType),
        storageReference: created.storageReference,
        coverNote: created.coverNote,
        status: created.status,
        submittedAt: created.createdAt,
      },
    },
  });
};

// ---------------------------------------------------------------------------
// Admin endpoints (authMiddleware + adminMiddleware required)
// ---------------------------------------------------------------------------

export const listAdminCareers = async (req: Request, res: Response) => {
  const q = String(req.query.q ?? "").trim();
  const department = String(req.query.department ?? "").trim();
  const status = String(req.query.status ?? "").trim();

  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ title: rx }, { department: rx }, { location: rx }];
  }
  if (department && department !== "all") {
    filter.department = department;
  }
  if (status && status !== "all") {
    filter.status = status;
  }

  const [positions, appCounts] = await Promise.all([
    JobPosition.find(filter).sort({ createdAt: -1 }).lean(),
    JobApplication.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $group: { _id: "$jobPositionId", count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(appCounts.map((row) => [String(row._id), row.count]));

  res.status(200).json({
    success: true,
    data: {
      positions: positions.map((doc) => ({
        ...sanitizePublicPosition(doc as never),
        applicantCount: countMap.get(String(doc._id)) || 0,
      })),
    },
  });
};

export const getAdminCareer = async (req: Request, res: Response) => {
  const id = assertValidObjectId(req.params.id, "job position ID");
  const doc = await JobPosition.findById(id).lean();
  if (!doc) {
    throw new ApiError(404, "Job position not found.", "JOB_NOT_FOUND");
  }

  const applications = await JobApplication.find({ jobPositionId: id })
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: {
      position: {
        ...sanitizePublicPosition(doc as never),
        applicantCount: applications.length,
      },
      applications: applications.map((app) => ({
        id: String(app._id),
        jobPositionId: String(app.jobPositionId),
        positionTitle: app.positionTitle,
        department: app.department,
        name: app.name,
        email: app.email,
        phone: app.phone,
        resumeFileName: app.resumeFileName,
        resumeFileSizeKb: app.resumeFileSizeKb,
        resumeMimeType: app.resumeMimeType || "",
        hasResumeFile: Boolean(app.resumeMimeType),
        storageReference: app.storageReference,
        coverNote: app.coverNote,
        status: app.status,
        submittedAt: app.createdAt,
      })),
    },
  });
};

export const createAdminCareer = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  const input = validateJobPositionPayload((req.body || {}) as Record<string, unknown>);
  const created = await JobPosition.create({
    ...input,
    createdBy: req.admin.id,
    updatedBy: req.admin.id,
  });

  await AuditLog.create({
    action: "CREATE_JOB_POSITION",
    actorAdminId: req.admin.id,
    targetType: "JobPosition",
    targetId: String(created._id),
    metadata: { title: created.title, status: created.status },
  }).catch(() => undefined);

  res.status(201).json({
    success: true,
    message: "Job position created.",
    data: {
      position: {
        ...sanitizePublicPosition(created.toObject() as never),
        applicantCount: 0,
      },
    },
  });
};

export const updateAdminCareer = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  const id = assertValidObjectId(req.params.id, "job position ID");
  const input = validateJobPositionPayload((req.body || {}) as Record<string, unknown>);

  const updated = await JobPosition.findByIdAndUpdate(
    id,
    {
      ...input,
      updatedBy: req.admin.id,
    },
    { returnDocument: "after", runValidators: true },
  ).lean();

  if (!updated) {
    throw new ApiError(404, "Job position not found.", "JOB_NOT_FOUND");
  }

  const applicantCount = await JobApplication.countDocuments({ jobPositionId: id });

  await AuditLog.create({
    action: "UPDATE_JOB_POSITION",
    actorAdminId: req.admin.id,
    targetType: "JobPosition",
    targetId: id,
    metadata: { title: (updated as { title: string }).title, status: (updated as { status: string }).status },
  }).catch(() => undefined);

  res.status(200).json({
    success: true,
    message: "Job position updated.",
    data: {
      position: {
        ...sanitizePublicPosition(updated as never),
        applicantCount,
      },
    },
  });
};

export const updateAdminCareerStatus = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  const id = assertValidObjectId(req.params.id, "job position ID");
  const status = validateJobStatus((req.body as { status?: unknown })?.status);

  const updated = await JobPosition.findByIdAndUpdate(
    id,
    {
      status,
      updatedBy: req.admin.id,
    },
    { returnDocument: "after", runValidators: true },
  ).lean();

  if (!updated) {
    throw new ApiError(404, "Job position not found.", "JOB_NOT_FOUND");
  }

  const applicantCount = await JobApplication.countDocuments({ jobPositionId: id });

  await AuditLog.create({
    action: "UPDATE_JOB_POSITION_STATUS",
    actorAdminId: req.admin.id,
    targetType: "JobPosition",
    targetId: id,
    metadata: { status },
  }).catch(() => undefined);

  res.status(200).json({
    success: true,
    message: `Position marked as ${status}.`,
    data: {
      position: {
        ...sanitizePublicPosition(updated as never),
        applicantCount,
      },
    },
  });
};

export const deleteAdminCareer = async (req: Request, res: Response) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  const id = assertValidObjectId(req.params.id, "job position ID");
  const deleted = await JobPosition.findByIdAndDelete(id).lean();
  if (!deleted) {
    throw new ApiError(404, "Job position not found.", "JOB_NOT_FOUND");
  }

  // Intentionally preserve JobApplication records so applicant history is never lost.
  const preservedApplications = await JobApplication.countDocuments({ jobPositionId: id });

  await AuditLog.create({
    action: "DELETE_JOB_POSITION",
    actorAdminId: req.admin.id,
    targetType: "JobPosition",
    targetId: id,
    metadata: {
      title: (deleted as { title: string }).title,
      preservedApplications,
    },
  }).catch(() => undefined);

  res.status(200).json({
    success: true,
    message: "Job position deleted. Associated applicant records have been preserved.",
    data: {
      id,
      preservedApplications,
    },
  });
};

export const listAdminCareerApplications = async (req: Request, res: Response) => {
  const jobPositionId = String(req.query.jobPositionId ?? "").trim();
  const filter: Record<string, unknown> = {};
  if (jobPositionId) {
    filter.jobPositionId = assertValidObjectId(jobPositionId, "job position ID");
  }

  const applications = await JobApplication.find(filter)
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: {
      applications: applications.map((app) => ({
        id: String(app._id),
        jobPositionId: String(app.jobPositionId),
        positionTitle: app.positionTitle,
        department: app.department,
        name: app.name,
        email: app.email,
        phone: app.phone,
        resumeFileName: app.resumeFileName,
        resumeFileSizeKb: app.resumeFileSizeKb,
        resumeMimeType: app.resumeMimeType || "",
        hasResumeFile: Boolean(app.resumeMimeType),
        storageReference: app.storageReference,
        coverNote: app.coverNote,
        status: app.status,
        submittedAt: app.createdAt,
      })),
    },
  });
};

export const getAdminCareerApplicationResume = async (
  req: Request,
  res: Response,
) => {
  const applicationId = assertValidObjectId(
    req.params.applicationId,
    "application ID",
  );
  const app = await JobApplication.findById(applicationId)
    .select("+resumeDataBase64")
    .lean();

  if (!app) {
    throw new ApiError(404, "Job application not found.", "APPLICATION_NOT_FOUND");
  }
  const base64 = String((app as { resumeDataBase64?: string }).resumeDataBase64 || "");
  if (!base64) {
    throw new ApiError(
      404,
      "Resume file content was not uploaded for this record.",
      "RESUME_NOT_FOUND",
    );
  }

  const buffer = Buffer.from(base64, "base64");
  const mimeType =
    String((app as { resumeMimeType?: string }).resumeMimeType || "").trim() ||
    "application/pdf";
  const safeName = String((app as { resumeFileName?: string }).resumeFileName || "resume.pdf")
    .replace(/["\\\r\n]/g, "_");

  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
  res.setHeader("Content-Length", String(buffer.length));
  res.status(200).send(buffer);
};

export const emailAdminCareerApplication = async (
  req: Request,
  res: Response,
) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  const applicationId = assertValidObjectId(
    req.params.applicationId,
    "application ID",
  );
  const { subject, body } = (req.body || {}) as {
    subject?: string;
    body?: string;
  };
  const cleanSubject = String(subject ?? "").trim();
  const cleanBody = String(body ?? "").trim();
  if (!cleanSubject || !cleanBody) {
    throw new ApiError(
      400,
      "Email subject and message body are required.",
      "VALIDATION_ERROR",
    );
  }

  const app = await JobApplication.findById(applicationId).lean();
  if (!app) {
    throw new ApiError(404, "Job application not found.", "APPLICATION_NOT_FOUND");
  }

  if (!isResendConfigured()) {
    throw new ApiError(
      400,
      "RESEND_API_KEY is not configured in Backend/.env.",
      "RESEND_NOT_CONFIGURED",
    );
  }

  const toEmail = String((app as { email: string }).email).trim().toLowerCase();
  const fromAddress = getResendFromAddress();
  const html = buildProfessionalEmailHtml({
    subject: cleanSubject,
    body: cleanBody,
    contactName: (app as { name?: string }).name,
    organisationName: `Careers — ${(app as { positionTitle?: string }).positionTitle || "Aeterna Tech Labs"}`,
    senderEmail: req.admin.email,
  });

  const sendRes = await sendEmailWithResend({
    to: toEmail,
    subject: cleanSubject,
    text: cleanBody,
    html,
    replyTo: req.admin.email,
  });

  await EmailMessage.create({
    to: toEmail,
    from: fromAddress,
    subject: cleanSubject,
    body: cleanBody,
    folder: sendRes.success ? "sent" : "failed",
    deliveryStatus: sendRes.success ? "Sent" : "Failed",
    providerMessageId: sendRes.id,
    deliveryError: sendRes.success ? undefined : sendRes.error,
    sentBy: req.admin.id,
  }).catch(() => undefined);

  if (!sendRes.success) {
    throw new ApiError(
      502,
      sendRes.error || "Email delivery failed.",
      "EMAIL_DELIVERY_FAILED",
    );
  }

  await AuditLog.create({
    action: "EMAIL_JOB_APPLICANT",
    actorAdminId: req.admin.id,
    targetType: "JobApplication",
    targetId: applicationId,
    metadata: { to: toEmail, subject: cleanSubject },
  }).catch(() => undefined);

  res.status(200).json({
    success: true,
    message: `Email sent to ${toEmail}.`,
    data: {
      messageId: sendRes.id,
      to: toEmail,
    },
  });
};

export const deleteAdminCareerApplication = async (
  req: Request,
  res: Response,
) => {
  if (!req.admin) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  const applicationId = assertValidObjectId(
    req.params.applicationId,
    "application ID",
  );
  const deleted = await JobApplication.findByIdAndDelete(applicationId).lean();
  if (!deleted) {
    throw new ApiError(404, "Job application not found.", "APPLICATION_NOT_FOUND");
  }

  await AuditLog.create({
    action: "DELETE_JOB_APPLICANT",
    actorAdminId: req.admin.id,
    targetType: "JobApplication",
    targetId: applicationId,
    metadata: {
      email: (deleted as { email?: string }).email,
      positionTitle: (deleted as { positionTitle?: string }).positionTitle,
    },
  }).catch(() => undefined);

  res.status(200).json({
    success: true,
    message: "Job application deleted.",
    data: { id: applicationId },
  });
};
