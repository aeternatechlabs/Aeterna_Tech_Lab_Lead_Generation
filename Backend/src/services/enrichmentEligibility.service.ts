import {
  ENRICHMENT_CONFIG,
  type EnrichmentOutcomeState,
} from "../constants/enrichment.constants";

export interface EnrichmentEligibilityInput {
  crmStage?: string;
  websiteStatus?: string;
  website?: string;
  enrichmentOutcome?: EnrichmentOutcomeState | string;
  lastEnrichedAt?: Date | null;
  hasContacts?: boolean;
}

export interface EnrichmentEligibilityResult {
  eligible: boolean;
  reason:
    | "suppressed"
    | "already_in_progress"
    | "explicit_refresh"
    | "never_enriched"
    | "retry_failed"
    | "website_without_contacts"
    | "cooldown_no_contacts"
    | "stale_refresh"
    | "already_enriched";
  targetStage?: "website_discovery" | "contact_extraction";
}

const IN_PROGRESS_STUCK_MS = 15 * 60 * 1000;

export function evaluateEnrichmentEligibility(
  entity: EnrichmentEligibilityInput,
  options: { forceRefresh?: boolean; nowMs?: number } = {},
): EnrichmentEligibilityResult {
  const nowMs = options.nowMs ?? Date.now();

  if (entity.crmStage === "suppressed") {
    return { eligible: false, reason: "suppressed" };
  }

  if (entity.enrichmentOutcome === "in_progress") {
    const updatedMs = entity.lastEnrichedAt
      ? new Date(entity.lastEnrichedAt).getTime()
      : 0;
    if (updatedMs > 0 && nowMs - updatedMs < IN_PROGRESS_STUCK_MS) {
      return { eligible: false, reason: "already_in_progress" };
    }
  }

  if (options.forceRefresh) {
    return {
      eligible: true,
      reason: "explicit_refresh",
      targetStage: "website_discovery",
    };
  }

  if (!entity.lastEnrichedAt || !entity.enrichmentOutcome || entity.enrichmentOutcome === "pending") {
    return {
      eligible: true,
      reason: "never_enriched",
      targetStage: "website_discovery",
    };
  }

  if (
    entity.enrichmentOutcome === "failed_provider" ||
    entity.enrichmentOutcome === "failed_extraction" ||
    entity.enrichmentOutcome === "in_progress"
  ) {
    return {
      eligible: true,
      reason: "retry_failed",
      targetStage: "website_discovery",
    };
  }

  if (
    entity.websiteStatus === "website_found" &&
    entity.website &&
    entity.hasContacts === false &&
    entity.enrichmentOutcome !== "completed_no_contacts"
  ) {
    return {
      eligible: true,
      reason: "website_without_contacts",
      targetStage: "contact_extraction",
    };
  }

  const ageDays =
    (nowMs - new Date(entity.lastEnrichedAt).getTime()) / (1000 * 60 * 60 * 24);

  if (entity.enrichmentOutcome === "completed_no_contacts") {
    if (ageDays < ENRICHMENT_CONFIG.noContactCooldownDays) {
      return { eligible: false, reason: "cooldown_no_contacts" };
    }
    return {
      eligible: true,
      reason: "stale_refresh",
      targetStage: "website_discovery",
    };
  }

  if (ageDays >= ENRICHMENT_CONFIG.staleAfterDays) {
    return {
      eligible: true,
      reason: "stale_refresh",
      targetStage: "website_discovery",
    };
  }

  return { eligible: false, reason: "already_enriched" };
}
