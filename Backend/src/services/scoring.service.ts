import { LEAD_SCORE_WEIGHTS } from "../constants/sources.constants";
import type { ScoreBreakdownItem } from "../types/organisation.types";

export interface LeadScoreInput {
  source: string;
  incorporationDate?: Date | null;
  lastVerifiedAt?: Date | null;
  hasAddress: boolean;
  hasStateAndCity: boolean;
  hasIdentifier: boolean;
  hasWebsite: boolean;
  websiteVerified: boolean;
  verifiedEmailCount: number;
  unverifiedEmailCount: number;
  phoneCount: number;
  isActiveBusiness: boolean;
}

const HIGH_RELIABILITY_SOURCES = new Set([
  "data_gov_mca",
  "mca",
  "aishe",
  "ugc",
  "aicte",
  "filesure",
  "sandbox",
  "gst_sp",
]);

export function computeLeadScore(input: LeadScoreInput): {
  leadScore: number;
  scoreBreakdown: ScoreBreakdownItem[];
} {
  const breakdown: ScoreBreakdownItem[] = [];

  // 1. Registration freshness (max 20)
  let freshnessPts = 6;
  let freshnessReason = "Registration date not specified (baseline score).";
  if (input.incorporationDate) {
    const ageDays =
      (Date.now() - input.incorporationDate.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays <= 90) {
      freshnessPts = 20;
      freshnessReason = "Incorporated within last 90 days.";
    } else if (ageDays <= 365) {
      freshnessPts = 15;
      freshnessReason = "Incorporated within last 12 months.";
    } else if (ageDays <= 365 * 5) {
      freshnessPts = 10;
      freshnessReason = "Established entity (1–5 years).";
    } else {
      freshnessPts = 8;
      freshnessReason = "Established entity (5+ years).";
    }
  }
  breakdown.push({
    factor: "Registration Freshness",
    points: freshnessPts,
    maxPoints: LEAD_SCORE_WEIGHTS.REGISTRATION_FRESHNESS_MAX,
    reason: freshnessReason,
  });

  // 2. Source reliability (max 20)
  const sourceReliable = HIGH_RELIABILITY_SOURCES.has(input.source);
  const sourcePts = sourceReliable ? 20 : 12;
  breakdown.push({
    factor: "Source Reliability",
    points: sourcePts,
    maxPoints: LEAD_SCORE_WEIGHTS.SOURCE_RELIABILITY_MAX,
    reason: sourceReliable
      ? `Authoritative or official dataset (${input.source}).`
      : `Secondary or imported source (${input.source}).`,
  });

  // 3. Data completeness (max 20)
  let completenessPts = 0;
  if (input.hasIdentifier) completenessPts += 10;
  if (input.hasAddress) completenessPts += 5;
  if (input.hasStateAndCity) completenessPts += 5;
  breakdown.push({
    factor: "Data Completeness",
    points: completenessPts,
    maxPoints: LEAD_SCORE_WEIGHTS.DATA_COMPLETENESS_MAX,
    reason: `Identifier (${input.hasIdentifier ? "yes" : "no"}), address (${input.hasAddress ? "yes" : "no"}), state/city (${input.hasStateAndCity ? "yes" : "no"}).`,
  });

  // 4. Contact availability (max 15)
  let contactPts = 0;
  if (input.verifiedEmailCount > 0 || input.unverifiedEmailCount > 0) {
    contactPts += 8;
  }
  if (input.phoneCount > 0) {
    contactPts += 7;
  }
  breakdown.push({
    factor: "Contact Availability",
    points: contactPts,
    maxPoints: LEAD_SCORE_WEIGHTS.CONTACT_AVAILABILITY_MAX,
    reason: `${input.verifiedEmailCount + input.unverifiedEmailCount} email(s), ${input.phoneCount} phone(s) found.`,
  });

  // 5. Verification confidence (max 10)
  let verifPts = 0;
  if (input.verifiedEmailCount > 0) verifPts += 6;
  if (input.websiteVerified) verifPts += 4;
  breakdown.push({
    factor: "Verification Confidence",
    points: verifPts,
    maxPoints: LEAD_SCORE_WEIGHTS.VERIFICATION_CONFIDENCE_MAX,
    reason:
      verifPts > 0
        ? "Email MX / domain verification passed."
        : "Pending contact/domain verification.",
  });

  // 6. Website availability (max 10)
  const websitePts = input.hasWebsite ? 10 : 0;
  breakdown.push({
    factor: "Website Availability",
    points: websitePts,
    maxPoints: LEAD_SCORE_WEIGHTS.WEBSITE_AVAILABILITY_MAX,
    reason: input.hasWebsite
      ? "Official website URL discovered."
      : "No official website recorded yet.",
  });

  // 7. Activity status (max 5)
  const activityPts = input.isActiveBusiness ? 5 : 0;
  breakdown.push({
    factor: "Business Activity Status",
    points: activityPts,
    maxPoints: LEAD_SCORE_WEIGHTS.ACTIVITY_STATUS_MAX,
    reason: input.isActiveBusiness
      ? "Active operational status."
      : "Inactive or unconfirmed operational status.",
  });

  const leadScore = Math.min(
    100,
    breakdown.reduce((sum, item) => sum + item.points, 0),
  );

  return { leadScore, scoreBreakdown: breakdown };
}

export function computeDigitalOpportunityScore(input: {
  websiteStatus?: string;
  websiteVerified?: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  isActiveBusiness: boolean;
}): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  if (input.websiteStatus === "no_website_found") {
    score += 45;
    reasons.push("No official website found (high website-build opportunity).");
  } else if (input.websiteStatus === "social_only") {
    score += 40;
    reasons.push("Social/directory presence only — needs dedicated official website.");
  } else if (
    input.websiteStatus === "website_outdated" ||
    input.websiteStatus === "website_needs_improvement" ||
    input.websiteStatus === "website_inactive"
  ) {
    score += 35;
    reasons.push(`Website flagged as ${input.websiteStatus}.`);
  } else if (!input.websiteVerified) {
    score += 15;
    reasons.push("Website ownership unverified.");
  }

  if (input.hasPhone) {
    score += 25;
    reasons.push("Public phone/landline available for outreach.");
  }
  if (input.hasEmail) {
    score += 15;
    reasons.push("Public business email discovered.");
  } else {
    score += 10;
    reasons.push("No visible business email on website.");
  }
  if (input.isActiveBusiness) {
    score += 10;
    reasons.push("Active registered business.");
  }

  return { score: Math.min(100, score), reasons };
}
