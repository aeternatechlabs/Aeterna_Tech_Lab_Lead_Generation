import { describe, expect, it } from "vitest";
import { evaluateEnrichmentEligibility } from "../src/services/enrichmentEligibility.service";
import { evaluateBudgetAllowance } from "../src/services/providerBudget.service";
import {
  normalizeIndianPhone,
  normalizeWebsiteDomain,
} from "../src/services/normalization.service";
import { isAggregatorHost } from "../src/integrations/tavily.client";

describe("Phase 14: Fully Automated Contact Discovery & Enrichment", () => {
  const nowMs = new Date("2026-12-04T12:00:00Z").getTime();

  it("schedules new business and college without website for website_discovery", () => {
    const newBiz = evaluateEnrichmentEligibility(
      { enrichmentOutcome: "pending", crmStage: "new", hasContacts: false },
      { nowMs },
    );
    const newCol = evaluateEnrichmentEligibility(
      { enrichmentOutcome: null, crmStage: "new", hasContacts: false },
      { nowMs },
    );

    expect(newBiz.eligible).toBe(true);
    expect(newBiz.targetStage).toBe("website_discovery");
    expect(newCol.eligible).toBe(true);
    expect(newCol.targetStage).toBe("website_discovery");
  });

  it("schedules existing business/college with verified website and missing contacts for contact_extraction", () => {
    const res = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_website_only",
        website: "https://examplecollege.edu.in",
        websiteStatus: "website_found",
        lastEnrichedAt: new Date(nowMs - 60_000),
        crmStage: "new",
        hasContacts: false,
      },
      { nowMs },
    );

    expect(res.eligible).toBe(true);
    expect(res.targetStage).toBe("contact_extraction");
  });

  it("skips recently completed records, suppressed records, and active in_progress leases", () => {
    const recentDone = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "completed_with_contacts",
        lastEnrichedAt: new Date(nowMs - 2 * 24 * 60 * 60 * 1000),
        hasContacts: true,
      },
      { nowMs },
    );
    const suppressed = evaluateEnrichmentEligibility(
      { enrichmentOutcome: "pending", crmStage: "suppressed" },
      { nowMs },
    );
    const inProgress = evaluateEnrichmentEligibility(
      {
        enrichmentOutcome: "in_progress",
        lastEnrichedAt: new Date(nowMs - 60_000),
      },
      { nowMs },
    );

    expect(recentDone.eligible).toBe(false);
    expect(suppressed.eligible).toBe(false);
    expect(inProgress.eligible).toBe(false);
  });

  it("rejects aggregator/directory domains and normalizes Indian phones cleanly", () => {
    expect(isAggregatorHost("justdial.com")).toBe(true);
    expect(isAggregatorHost("indiamart.com")).toBe(true);
    expect(isAggregatorHost("linkedin.com")).toBe(true);
    expect(isAggregatorHost("fergusson.edu")).toBe(false);

    expect(normalizeWebsiteDomain("https://www.fergusson.edu/contact")).toBe(
      "fergusson.edu",
    );
    expect(normalizeIndianPhone("020-67656000")).toBe("02067656000");
    expect(normalizeIndianPhone("+91 98765 43210")).toBe("+919876543210");
  });

  it("stops dispatching when daily or monthly provider budget is exhausted", () => {
    const dailyExhausted = evaluateBudgetAllowance({
      dailyUsed: 2000,
      monthlyUsed: 2000,
      dailyBudget: 2000,
      monthlyBudget: 20000,
      estimatedCredits: 1,
    });
    const monthlyExhausted = evaluateBudgetAllowance({
      dailyUsed: 10,
      monthlyUsed: 20000,
      dailyBudget: 2000,
      monthlyBudget: 20000,
      estimatedCredits: 1,
    });
    const ok = evaluateBudgetAllowance({
      dailyUsed: 100,
      monthlyUsed: 500,
      dailyBudget: 2000,
      monthlyBudget: 20000,
      estimatedCredits: 1,
    });

    expect(dailyExhausted.allowed).toBe(false);
    expect(dailyExhausted.reason).toBe("daily_budget_exhausted");
    expect(monthlyExhausted.allowed).toBe(false);
    expect(monthlyExhausted.reason).toBe("monthly_budget_exhausted");
    expect(ok.allowed).toBe(true);
  });
});
