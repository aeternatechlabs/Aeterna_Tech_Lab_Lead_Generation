import { describe, expect, it, vi } from "vitest";

vi.mock("../src/models/OpportunitySettings", () => ({
  OpportunitySettings: {
    findOne: () => ({
      lean: async () => ({
        capabilities: [
          { name: "Frontend", technologies: ["React", "TypeScript"], keywords: ["web dashboard"] },
          { name: "AI", technologies: ["Generative AI"], keywords: ["chatbot"] },
        ],
        preferredCategories: ["web development", "AI integration"],
        scopeKeywords: ["dashboard", "api", "automation"],
        minimumBudget: 25000,
      }),
    }),
  },
}));

import { normalizeOpportunityKey, scoreOpportunity } from "../src/services/opportunityScoring.service";

describe("project opportunity scoring and deduplication", () => {
  it("normalizes equivalent source URLs for duplicate detection", () => {
    const a = normalizeOpportunityKey({ title: "Build a dashboard", sourceUrl: "https://example.com/jobs/123/?ref=feed#details" });
    const b = normalizeOpportunityKey({ title: "Different title", sourceUrl: "https://EXAMPLE.com/jobs/123" });
    expect(a).toBe(b);
  });

  it("uses title and client identity when no source URL is supplied", () => {
    const a = normalizeOpportunityKey({ title: "Build a dashboard", clientName: "Acme" });
    const b = normalizeOpportunityKey({ title: "Build a dashboard", clientName: "Acme" });
    expect(a).toBe(b);
  });

  it("returns an explainable score bounded from zero to one hundred", async () => {
    const result = await scoreOpportunity({
      title: "React TypeScript web dashboard",
      description: "Build a responsive web dashboard with API integration, automation and clear documentation for an internal operations team.",
      category: "Web Development",
      technologies: ["React", "TypeScript", "REST API"],
      budget: { min: 30000, max: 60000 },
    });
    expect(result.relevanceScore).toBeGreaterThan(0);
    expect(result.relevanceScore).toBeLessThanOrEqual(100);
    expect(result.scoreBreakdown.reduce((sum, factor) => sum + factor.maxPoints, 0)).toBe(100);
    expect(result.scoreBreakdown.map((factor) => factor.factor)).toEqual([
      "Technology match", "Category match", "Scope suitability", "Budget suitability", "Clarity and recency",
    ]);
  });

  it("does not award recency points when a posted date is unknown", async () => {
    const result = await scoreOpportunity({ title: "React dashboard", description: "Build a React dashboard.", category: "Web Development" });
    const factor = result.scoreBreakdown.find((item) => item.factor === "Clarity and recency");
    expect(factor?.reason).toContain("posting date unknown");
  });
});