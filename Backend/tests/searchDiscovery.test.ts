import { beforeEach, describe, expect, it, vi } from "vitest";

const searchWithProgressiveFallback = vi.fn();

vi.mock("../src/services/searchProviderManager.service", () => ({
  searchWithProgressiveFallback: (...args: unknown[]) =>
    searchWithProgressiveFallback(...args),
}));

import { runSearchDiscovery } from "../src/services/searchDiscovery.service";

describe("Search & Discovery service", () => {
  beforeEach(() => {
    searchWithProgressiveFallback.mockReset();
    searchWithProgressiveFallback.mockResolvedValue({
      results: [
        {
          provider: "brave",
          title: "Aeterna Tech Labs",
          url: "https://aeterna.example/",
          domain: "aeterna.example",
          snippet: "Company website",
          query: "Aeterna Tech Labs",
          retrievedAt: "2026-12-05T00:00:00.000Z",
        },
      ],
      picked: null,
      providerUsed: "brave",
      providersAttempted: [
        { provider: "brave", status: "ok", durationMs: 120, creditsUsed: 1 },
      ],
      totalCreditsUsed: 1,
    });
  });

  it("runs a standalone search request without requiring a canonical entity", async () => {
    const result = await runSearchDiscovery({
      query: "AI startups in Pune",
      entityName: "AI startups",
      identifiers: ["CIN123456"],
    });

    expect(searchWithProgressiveFallback).toHaveBeenCalledWith({
      query: "AI startups in Pune",
      entityName: "AI startups",
      identifiers: ["CIN123456"],
    });
    expect(result.results).toHaveLength(1);
    expect(result.providerUsed).toBe("brave");
    expect(result.totalCreditsUsed).toBe(1);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("uses the query as the entity label when no entityName is supplied", async () => {
    await runSearchDiscovery({ query: "colleges in Maharashtra" });

    expect(searchWithProgressiveFallback).toHaveBeenCalledWith({
      query: "colleges in Maharashtra",
      entityName: "colleges in Maharashtra",
      identifiers: [],
    });
  });
});
