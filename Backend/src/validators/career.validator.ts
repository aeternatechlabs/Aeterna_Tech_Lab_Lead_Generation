import { ApiError } from "../utils/ApiError";
import type {
  EmploymentType,
  JobPositionStatus,
  WorkMode,
} from "../models/JobPosition";

export const VALID_EMPLOYMENT_TYPES: EmploymentType[] = [
  "Full-time",
  "Part-time",
  "Internship",
  "Contract",
];

export const VALID_WORK_MODES: WorkMode[] = ["On-site", "Remote", "Hybrid"];

export const VALID_JOB_STATUSES: JobPositionStatus[] = [
  "Draft",
  "Published",
  "Closed",
];

export interface ValidatedJobPositionInput {
  title: string;
  department: string;
  employmentType: EmploymentType;
  location: string;
  workMode: WorkMode;
  vacancies: number;
  experience: string;
  salaryRange: string;
  shortDescription: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  applicationInstructions: string;
  applicationUrl: string;
  applicationDeadline: Date | null;
  status: JobPositionStatus;
}

function normalizeStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeDeadline(value: unknown): Date | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const raw = String(value).trim();
  if (!raw) return null;
  // Treat date-only YYYY-MM-DD as end of that UTC day so "today" remains open
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? `${raw}T23:59:59.999Z`
    : raw;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, "Invalid application deadline date.", "INVALID_DEADLINE");
  }
  return parsed;
}

export function validateJobPositionPayload(
  raw: Record<string, unknown>,
): ValidatedJobPositionInput {
  const title = String(raw.title ?? "").trim();
  const department = String(raw.department ?? "").trim();
  const location = String(raw.location ?? "").trim();
  const shortDescription = String(raw.shortDescription ?? "").trim();

  if (!title) {
    throw new ApiError(400, "Job title is required.", "VALIDATION_ERROR");
  }
  if (!department) {
    throw new ApiError(400, "Department is required.", "VALIDATION_ERROR");
  }
  if (!location) {
    throw new ApiError(400, "Job location is required.", "VALIDATION_ERROR");
  }
  if (!shortDescription) {
    throw new ApiError(400, "Short description is required.", "VALIDATION_ERROR");
  }

  const employmentType = String(
    raw.employmentType ?? "Full-time",
  ).trim() as EmploymentType;
  if (!VALID_EMPLOYMENT_TYPES.includes(employmentType)) {
    throw new ApiError(400, "Invalid employment type.", "VALIDATION_ERROR");
  }

  const workMode = String(raw.workMode ?? "Hybrid").trim() as WorkMode;
  if (!VALID_WORK_MODES.includes(workMode)) {
    throw new ApiError(400, "Invalid work mode.", "VALIDATION_ERROR");
  }

  const status = String(raw.status ?? "Draft").trim() as JobPositionStatus;
  if (!VALID_JOB_STATUSES.includes(status)) {
    throw new ApiError(400, "Invalid position status.", "VALIDATION_ERROR");
  }

  const vacanciesNum = Number(raw.vacancies ?? 1);
  if (!Number.isInteger(vacanciesNum) || vacanciesNum < 1) {
    throw new ApiError(
      400,
      "Number of vacancies must be at least 1.",
      "VALIDATION_ERROR",
    );
  }

  const applicationUrl = String(raw.applicationUrl ?? "").trim();
  if (applicationUrl && !/^https?:\/\/\S+$/i.test(applicationUrl)) {
    throw new ApiError(
      400,
      "Application URL must start with http:// or https://.",
      "VALIDATION_ERROR",
    );
  }

  return {
    title,
    department,
    employmentType,
    location,
    workMode,
    vacancies: vacanciesNum,
    experience: String(raw.experience ?? "").trim(),
    salaryRange: String(raw.salaryRange ?? "").trim(),
    shortDescription,
    description: String(raw.description ?? "").trim(),
    responsibilities: normalizeStringList(raw.responsibilities),
    requirements: normalizeStringList(raw.requirements),
    applicationInstructions: String(raw.applicationInstructions ?? "").trim(),
    applicationUrl,
    applicationDeadline: normalizeDeadline(raw.applicationDeadline),
    status,
  };
}

export function validateJobStatus(statusRaw: unknown): JobPositionStatus {
  const status = String(statusRaw ?? "").trim() as JobPositionStatus;
  if (!VALID_JOB_STATUSES.includes(status)) {
    throw new ApiError(
      400,
      "Status must be Draft, Published, or Closed.",
      "VALIDATION_ERROR",
    );
  }
  return status;
}

export function isPositionPubliclyOpen(
  position: {
    status?: string;
    applicationDeadline?: Date | string | null;
  },
  now: Date = new Date(),
): boolean {
  if (position.status !== "Published") return false;
  if (position.applicationDeadline) {
    const deadline = new Date(position.applicationDeadline);
    if (!Number.isNaN(deadline.getTime()) && deadline.getTime() < now.getTime()) {
      return false;
    }
  }
  return true;
}

export function sanitizePublicPosition(doc: {
  _id: unknown;
  title: string;
  department: string;
  employmentType: string;
  location: string;
  workMode: string;
  vacancies: number;
  experience?: string;
  salaryRange?: string;
  shortDescription: string;
  description?: string;
  responsibilities?: string[];
  requirements?: string[];
  applicationInstructions?: string;
  applicationUrl?: string;
  applicationDeadline?: Date | string | null;
  status: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}) {
  return {
    id: String(doc._id),
    title: doc.title,
    department: doc.department,
    employmentType: doc.employmentType,
    location: doc.location,
    workMode: doc.workMode,
    vacancies: doc.vacancies,
    experience: doc.experience || "",
    salaryRange: doc.salaryRange || "",
    shortDescription: doc.shortDescription,
    description: doc.description || "",
    responsibilities: Array.isArray(doc.responsibilities) ? doc.responsibilities : [],
    requirements: Array.isArray(doc.requirements) ? doc.requirements : [],
    applicationInstructions: doc.applicationInstructions || "",
    applicationUrl: doc.applicationUrl || "",
    applicationDeadline: doc.applicationDeadline || null,
    status: doc.status,
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
  };
}

function inferResumeMimeType(fileName: string, provided?: unknown): string {
  const raw = String(provided ?? "").trim().toLowerCase();
  if (
    raw === "application/pdf" ||
    raw === "application/msword" ||
    raw ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return raw;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "application/octet-stream";
}

export function validateApplicationPayload(raw: Record<string, unknown>) {
  const name = String(raw.name ?? "").trim();
  const email = String(raw.email ?? "").trim().toLowerCase();
  const phone = String(raw.phone ?? "").trim();
  const resumeFileName = String(raw.resumeFileName ?? "").trim();
  const storageReference = String(raw.storageReference ?? "").trim();
  const coverNote = String(raw.coverNote ?? "").trim();
  const resumeFileSizeKb = Math.max(1, Math.round(Number(raw.resumeFileSizeKb ?? 1)));
  const resumeDataBase64 = String(raw.resumeDataBase64 ?? "").trim();
  const resumeMimeType = resumeDataBase64
    ? inferResumeMimeType(resumeFileName, raw.resumeMimeType)
    : "";

  if (!name || !email || !phone || !resumeFileName || !storageReference) {
    throw new ApiError(
      400,
      "Name, email, phone, and resume are required.",
      "VALIDATION_ERROR",
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, "Please enter a valid email address.", "VALIDATION_ERROR");
  }
  if (resumeDataBase64) {
    const decodedBytes = Buffer.byteLength(resumeDataBase64, "base64");
    if (decodedBytes > 5 * 1024 * 1024) {
      throw new ApiError(
        400,
        "Resume file exceeds the 5 MB maximum upload size.",
        "VALIDATION_ERROR",
      );
    }
  }

  return {
    name,
    email,
    phone,
    resumeFileName,
    resumeFileSizeKb,
    resumeMimeType,
    resumeDataBase64,
    storageReference,
    coverNote,
  };
}
