import crypto from "node:crypto";
import {
  buildSafeKpppTenderUrl,
  type KpppRawTender,
} from "../integrations/kppp.connector";
import type { KpppCategory, KpppStatusLabel } from "../models/KpppTender";

export interface KpppScoringWeights {
  valueWeight: number;
  deadlineWeight: number;
  categoryWeight: number;
  completenessWeight: number;
}

export const DEFAULT_KPPP_WEIGHTS: KpppScoringWeights = {
  valueWeight: 35,
  deadlineWeight: 25,
  categoryWeight: 20,
  completenessWeight: 20,
};

/**
 * Parses KPPP date strings formatted as "DD-MM-YYYY HH:mm:ss" (IST) or ISO 8601.
 * Returns null if empty or invalid (never fabricates dates).
 */
export function parseKpppDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  const str = String(raw).trim();
  if (!str) return null;

  const ddmmyyyy = str.match(
    /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (ddmmyyyy) {
    const [, dd, mm, yyyy, hh = "00", min = "00", ss = "00"] = ddmmyyyy;
    const iso = `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`;
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function resolveKpppStatusLabel(
  sourceStatus: string,
  submissionDeadline: Date | null,
  now: Date = new Date(),
): KpppStatusLabel {
  const upper = String(sourceStatus || "").trim().toUpperCase();
  if (upper.includes("AWARD")) return "Awarded";
  if (upper.includes("CANCEL")) return "Cancelled";
  if (upper.includes("CLOSE") || upper.includes("EXPIRE")) return "Closed";

  if (submissionDeadline && submissionDeadline.getTime() < now.getTime()) {
    return "Closed";
  }

  if (upper.includes("PUBLISH") || upper === "LIVE" || upper === "OPEN") {
    if (submissionDeadline) {
      const hoursLeft =
        (submissionDeadline.getTime() - now.getTime()) / (1000 * 60 * 60);
      if (hoursLeft >= 0 && hoursLeft <= 72) {
        return "Closing Soon";
      }
    }
    return "Live";
  }

  return "Other";
}

function cleanString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function cleanNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function extractKarnatakaDistrict(location: string | null): string | null {
  if (!location) return null;
  const knownDistricts = [
    "Bengaluru",
    "Bangalore",
    "Mysuru",
    "Mysore",
    "Udupi",
    "Dakshina Kannada",
    "Mangaluru",
    "Mangalore",
    "Belagavi",
    "Belgaum",
    "Hubballi",
    "Dharwad",
    "Kalaburagi",
    "Gulbarga",
    "Vijayapura",
    "Bijapur",
    "Ballari",
    "Bellary",
    "Shivamogga",
    "Shimoga",
    "Tumakuru",
    "Tumkur",
    "Davanagere",
    "Hassan",
    "Mandya",
    "Bidar",
    "Raichur",
    "Chikkamagaluru",
    "Kodagu",
    "Kolar",
    "Chitradurga",
    "Bagalkot",
    "Bagalkote",
    "Gadag",
    "Haveri",
    "Koppal",
    "Yadgir",
    "Chamarajanagar",
    "Chikkaballapur",
    "Ramanagara",
    "Uttara Kannada",
    "Vijayanagara",
  ];
  const lower = location.toLowerCase();
  for (const dist of knownDistricts) {
    if (lower.includes(dist.toLowerCase())) {
      return dist;
    }
  }
  return null;
}

export function computeKpppScore(
  tender: {
    tenderValue: number | null;
    tenderCategory: KpppCategory;
    submissionDeadline: Date | null;
    statusLabel: KpppStatusLabel;
    description: string | null;
    department: string | null;
    location: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
  },
  weights: KpppScoringWeights = DEFAULT_KPPP_WEIGHTS,
  now: Date = new Date(),
) {
  const breakdown: Array<{
    factor: string;
    points: number;
    maxPoints: number;
    reason: string;
  }> = [];

  // 1. Tender value factor
  let valuePts = 0;
  let valueReason = "Tender value not disclosed (ECV null)";
  if (tender.tenderValue !== null) {
    if (tender.tenderValue >= 5_000_000) {
      valuePts = weights.valueWeight;
      valueReason = "High-value tender (>= ₹50 Lakh)";
    } else if (tender.tenderValue >= 1_000_000) {
      valuePts = Math.round(weights.valueWeight * 0.75);
      valueReason = "Mid-high value tender (₹10L – ₹50L)";
    } else if (tender.tenderValue >= 200_000) {
      valuePts = Math.round(weights.valueWeight * 0.5);
      valueReason = "Standard value tender (₹2L – ₹10L)";
    } else {
      valuePts = Math.round(weights.valueWeight * 0.25);
      valueReason = "Smaller value tender (< ₹2L)";
    }
  }
  breakdown.push({
    factor: "Tender Value",
    points: valuePts,
    maxPoints: weights.valueWeight,
    reason: valueReason,
  });

  // 2. Deadline / timeliness factor
  let deadlinePts = 0;
  let deadlineReason = "Closed or no active deadline";
  if (
    (tender.statusLabel === "Live" || tender.statusLabel === "Closing Soon") &&
    tender.submissionDeadline
  ) {
    const daysLeft =
      (tender.submissionDeadline.getTime() - now.getTime()) /
      (1000 * 60 * 60 * 24);
    if (daysLeft >= 5) {
      deadlinePts = weights.deadlineWeight;
      deadlineReason = `${Math.floor(daysLeft)} days remaining to prepare bid`;
    } else if (daysLeft >= 2) {
      deadlinePts = Math.round(weights.deadlineWeight * 0.75);
      deadlineReason = `${Math.ceil(daysLeft)} days left (closing soon)`;
    } else if (daysLeft >= 0) {
      deadlinePts = Math.round(weights.deadlineWeight * 0.4);
      deadlineReason = "Closing within 48 hours";
    }
  }
  breakdown.push({
    factor: "Submission Window",
    points: deadlinePts,
    maxPoints: weights.deadlineWeight,
    reason: deadlineReason,
  });

  // 3. Category fit factor
  const categoryPts =
    tender.tenderCategory === "Services"
      ? weights.categoryWeight
      : tender.tenderCategory === "Goods"
        ? Math.round(weights.categoryWeight * 0.85)
        : Math.round(weights.categoryWeight * 0.75);
  breakdown.push({
    factor: "Category Fit",
    points: categoryPts,
    maxPoints: weights.categoryWeight,
    reason: `${tender.tenderCategory} procurement category`,
  });

  // 4. Data completeness factor
  let presentCount = 0;
  if (tender.description) presentCount++;
  if (tender.department) presentCount++;
  if (tender.location) presentCount++;
  if (tender.contactEmail || tender.contactPhone) presentCount++;
  const completenessPts = Math.round((presentCount / 4) * weights.completenessWeight);
  breakdown.push({
    factor: "Data Completeness",
    points: completenessPts,
    maxPoints: weights.completenessWeight,
    reason: `${presentCount}/4 key metadata fields available`,
  });

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      breakdown.reduce((sum, item) => sum + item.points, 0),
    ),
  );

  return { leadScore: totalScore, scoreBreakdown: breakdown };
}

export function normalizeKpppRawTender(
  raw: KpppRawTender,
  category: KpppCategory,
  weights: KpppScoringWeights = DEFAULT_KPPP_WEIGHTS,
  now: Date = new Date(),
) {
  const tenderId = String(raw.id ?? "").trim();
  if (!tenderId) {
    throw new Error("KPPP tender record missing id.");
  }

  const tenderReferenceNumber =
    cleanString(raw.tenderNumber) || `KPPP-${category.toUpperCase()}-${tenderId}`;
  const title = cleanString(raw.title) || tenderReferenceNumber;
  const description = cleanString(raw.description);
  const department = cleanString(raw.deptName);
  const organisation = cleanString(raw.organisationName) || department;
  const location = cleanString(raw.locationName);
  const district = cleanString(raw.districtName) || extractKarnatakaDistrict(location);
  const sourceStatus = cleanString(raw.status) || "PUBLISHED";
  const sourceStatusText = cleanString(raw.statusText);

  const publishedDate = parseKpppDate(raw.publishedDate);
  const submissionStartDate = parseKpppDate(raw.submissionStartDate);
  const submissionDeadline = parseKpppDate(raw.tenderClosureDate);
  const openingDate = parseKpppDate(raw.openingDate);

  const statusLabel = resolveKpppStatusLabel(
    sourceStatus,
    submissionDeadline,
    now,
  );

  const tenderValue = cleanNumber(raw.ecv);
  const emdAmount = cleanNumber(raw.emdAmount);
  const tenderFee = cleanNumber(raw.tenderFee);

  const contactPerson = cleanString(raw.contactPerson);
  const contactEmail = cleanString(raw.contactEmail);
  const contactPhone = cleanString(raw.contactPhone);

  const originalTenderUrl = buildSafeKpppTenderUrl(tenderId);
  const tenderDocumentUrl = cleanString(raw.fileName)
    ? originalTenderUrl
    : null;

  const { leadScore, scoreBreakdown } = computeKpppScore(
    {
      tenderValue,
      tenderCategory: category,
      submissionDeadline,
      statusLabel,
      description,
      department,
      location,
      contactEmail,
      contactPhone,
    },
    weights,
    now,
  );

  const hashBasis = JSON.stringify({
    tenderId,
    tenderReferenceNumber,
    title,
    description,
    department,
    sourceStatus,
    tenderValue,
    publishedDate: publishedDate?.toISOString() ?? null,
    submissionDeadline: submissionDeadline?.toISOString() ?? null,
    location,
  });
  const sourcePayloadHash = crypto
    .createHash("sha256")
    .update(hashBasis)
    .digest("hex");

  return {
    tenderId,
    nitId: cleanString(raw.nitId),
    tenderReferenceNumber,
    title,
    description,
    department,
    deptId: cleanString(raw.deptId),
    organisation,
    tenderCategory: category,
    workCategoryName: cleanString(raw.workCategoryName),
    tenderType: cleanString(raw.tenderType),
    invitingStrategy: cleanString(raw.invitingStrategyText) || cleanString(raw.invitingStrategy),
    sourceStatus,
    sourceStatusText,
    statusLabel,
    tenderValue,
    emdAmount,
    tenderFee,
    publishedDate,
    submissionStartDate,
    submissionDeadline,
    openingDate,
    location,
    locationId: cleanString(raw.locationId),
    district,
    state: "Karnataka",
    contactPerson,
    contactEmail,
    contactPhone,
    tenderDocumentUrl,
    originalTenderUrl,
    awardInfo: raw.awardInfo ?? null,
    contractInfo: raw.contractInfo ?? null,
    lastSourceUpdateAt: publishedDate,
    lastSyncedAt: now,
    sourcePayloadHash,
    leadScore,
    scoreBreakdown,
  };
}
