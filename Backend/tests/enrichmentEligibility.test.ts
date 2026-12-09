import { describe, expect, it } from "vitest";
import { evaluateEnrichmentEligibility } from "../src/services/enrichmentEligibility.service";
import { ENRICHMENT_CONFIG } from "../src/constants/enrichment.constants";

describe("evaluateEnrichmentEligibility", () => {
  const nowMs = new Date("2026-12-01T12:00:00Z").getTime();

  it("rejects suppressed entities even when forceRefresh is requested", () => {
    const res = evaluateEnrichmentEligibility(
      { crmStage: "suppressed" },
      { forceRefresh: true, nowMs },
    );
    expect(res).toEqual({ eligible: false, reason: "suppressed" });
  });

  it("skips entities currently in_progress within the 15-minute lock window", () => {
    const res = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "in_progress",
        lastEnrichedAt: new Date(nowMs - 5 * 60 * 1000),
      },
      { forceRefresh: true, nowMs },
    );
    expect(res).toEqual({ eligible: false, reason: "already_in_progress" });
  });

  it("allows stale in_progress records past 15 minutes to be re-queued", () => {
    const res = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "in_progress",
        lastEnrichedAt: new Date(nowMs - 20 * 60 * 1000),
      },
      { nowMs },
    );
    expect(res).toEqual({
      eligible: true,
      reason: "retry_failed",
      targetStage: "website_discovery",
    });
  });

  it("allows explicit forceRefresh when not suppressed or actively in_progress", () => {
    const res = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_with_contacts",
        lastEnrichedAt: new Date(nowMs - 60 * 1000),
      },
      { forceRefresh: true, nowMs },
    );
    expect(res).toEqual({
      eligible: true,
      reason: "explicit_refresh",
      targetStage: "website_discovery",
    });
  });

  it("marks never-enriched or pending entities eligible for website_discovery", () => {
    expect(evaluateEnrichmentEligibility({}, { nowMs })).toEqual({
      eligible: true,
      reason: "never_enriched",
      targetStage: "website_discovery",
    });

    expect(
      evaluateEnrichmentEligibility({ enrichmentOutcome: "pending" }, { nowMs }),
    ).toEqual({
      eligible: true,
      reason: "never_enriched",
      targetStage: "website_discovery",
    });
  });

  it("allows retrying failed_provider and failed_extraction records", () => {
    for (const outcome of ["failed_provider", "failed_extraction"] as const) {
      const res = evaluateEnrichmentEligibility(
        {
          enrichmentOutcome: outcome,
          lastEnrichedAt: new Date(nowMs - 60 * 1000),
        },
        { nowMs },
      );
      expect(res).toEqual({
        eligible: true,
        reason: "retry_failed",
        targetStage: "website_discovery",
      });
    }
  });

  it("targets contact_extraction when website is found but contacts are missing", () => {
    const res = evaluateEnrichmentEligibility(
      {
        websiteStatus: "website_found",
        website: "https://example.co.in",
        enrichmentOutcome: "completed_website_only",
        lastEnrichedAt: new Date(nowMs - 60 * 1000),
        hasContacts: false,
      },
      { nowMs },
    );
    expect(res).toEqual({
      eligible: true,
      reason: "website_without_contacts",
      targetStage: "contact_extraction",
    });
  });

  it("respects no-contact cooldown and refreshes after cooldown expires", () => {
    const withinCooldown = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_no_contacts",
        lastEnrichedAt: new Date(
          nowMs - (ENRICHMENT_CONFIG.noContactCooldownDays - 1) * 24 * 60 * 60 * 1000,
        ),
      },
      { nowMs },
    );
    expect(withinCooldown).toEqual({
      eligible: false,
      reason: "cooldown_no_contacts",
    });

    const pastCooldown = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_no_contacts",
        lastEnrichedAt: new Date(
          nowMs - (ENRICHMENT_CONFIG.noContactCooldownDays + 1) * 24 * 60 * 60 * 1000,
        ),
      },
      { nowMs },
    );
    expect(pastCooldown).toEqual({
      eligible: true,
      reason: "stale_refresh",
      targetStage: "website_discovery",
    });
  });

  it("skips recently enriched records and marks stale records eligible", () => {
    const fresh = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_with_contacts",
        lastEnrichedAt: new Date(
          nowMs - (ENRICHMENT_CONFIG.staleAfterDays - 2) * 24 * 60 * 60 * 1000,
        ),
        hasContacts: true,
      },
      { nowMs },
    );
    expect(fresh).toEqual({ eligible: false, reason: "already_enriched" });

    const stale = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_with_contacts",
        lastEnrichedAt: new Date(
          nowMs - (ENRICHMENT_CONFIG.staleAfterDays + 1) * 24 * 60 * 60 * 1000,
        ),
        hasContacts: true,
      },
      { nowMs },
    );
    expect(stale).toEqual({
      eligible: true,
      reason: "stale_refresh",
      targetStage: "website_discovery",
    });
  });
});
