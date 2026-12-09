import { describe, expect, it } from "vitest";
import { evaluateBudgetAllowance } from "../src/services/providerBudget.service";
import {
  extractSocialProfilesFromSearchResults,
  isDirectoryOrAggregatorResult,
} from "../src/integrations/tavily.client";
import { computeLatencyPercentiles } from "../src/services/analytics.service";

describe("provider budget & heuristic directory rejection", () => {
  it("allows spend when within daily and monthly budgets", () => {
    expect(
      evaluateBudgetAllowance({
        dailyUsed: 100,
        monthlyUsed: 1000,
        dailyBudget: 250,
        monthlyBudget: 5000,
        estimatedCredits: 2,
      }),
    ).toEqual({ allowed: true });
  });

  it("blocks spend when daily or monthly budget is exhausted", () => {
    expect(
      evaluateBudgetAllowance({
        dailyUsed: 249,
        monthlyUsed: 1000,
        dailyBudget: 250,
        monthlyBudget: 5000,
        estimatedCredits: 2,
      }),
    ).toEqual({ allowed: false, reason: "daily_budget_exhausted" });

    expect(
      evaluateBudgetAllowance({
        dailyUsed: 10,
        monthlyUsed: 4999,
        dailyBudget: 250,
        monthlyBudget: 5000,
        estimatedCredits: 2,
      }),
    ).toEqual({ allowed: false, reason: "monthly_budget_exhausted" });
  });

  it("rejects unknown aggregator domains using URL path and title heuristics", () => {
    expect(
      isDirectoryOrAggregatorResult(
        new URL("https://some-registry-mirror.in/company-profile/abc-ltd"),
        "ABC Ltd Profile",
      ),
    ).toBe(true);

    expect(
      isDirectoryOrAggregatorResult(
        new URL("https://bizstats.example.in/entity/123"),
        "ABC Pvt Ltd - Financials & Directors",
      ),
    ).toBe(true);

    expect(
      isDirectoryOrAggregatorResult(
        new URL("https://chandanbrightbars.com/contact"),
        "Chandan Bright Bars Private Limited - Contact Us",
      ),
    ).toBe(false);
  });

  it("extracts matching social/directory profiles and computes p50/p95 latency percentiles", () => {
    const profiles = extractSocialProfilesFromSearchResults(
      [
        {
          title: "Chandan Bright Bars Pvt Ltd | LinkedIn",
          url: "https://www.linkedin.com/company/chandan-bright-bars",
          content: "Steel manufacturer",
        },
        {
          title: "Unrelated Corp | LinkedIn",
          url: "https://www.linkedin.com/company/unrelated-xyz",
          content: "Other",
        },
      ],
      "Chandan Bright Bars Private Limited",
    );
    expect(profiles).toEqual(["https://www.linkedin.com/company/chandan-bright-bars"]);

    const stats = computeLatencyPercentiles([500, 1000, 1500, 2000, 10000]);
    expect(stats.count).toBe(5);
    expect(stats.avgMs).toBe(3000);
    expect(stats.p50Ms).toBe(1500);
    expect(stats.p95Ms).toBe(10000);
  });
});
