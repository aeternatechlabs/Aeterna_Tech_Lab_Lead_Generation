import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateOne } = vi.hoisted(() => ({ updateOne: vi.fn() }));

vi.mock("../src/models/DiscoveryCandidate", () => ({
  DiscoveryCandidate: { updateOne },
}));

import { persistSearchCandidates } from "../src/services/discoveryCandidate.service";

describe("Discovery candidate persistence", () => {
  beforeEach(() => {
    updateOne.mockReset().mockResolvedValue({ acknowledged: true });
  });

  it("stores provider results as pending review evidence without importing CRM entities", async () => {
    const result = await persistSearchCandidates("AI startups in Pune", {
      results: [
        {
          provider: "brave",
          title: "Example AI",
          url: "https://example.ai/about",
          domain: "www.example.ai",
          snippet: "AI company in Pune",
          query: "AI startups in Pune",
          retrievedAt: "2026-12-05T00:00:00.000Z",
        },
      ],
      picked: null,
      providerUsed: "brave",
      providersAttempted: [],
      totalCreditsUsed: 1,
    });

    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update, options] = updateOne.mock.calls[0];
    expect(filter).toMatchObject({
      provider: "brave",
      url: "https://example.ai/about",
    });
    expect(update.$setOnInsert).toMatchObject({
      query: "AI startups in Pune",
      domain: "example.ai",
      reviewStatus: "pending",
      isPickedWebsite: false,
    });
    expect(options).toEqual({ upsert: true });
    expect(result.savedCount).toBe(1);
    expect(result.queryHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("skips malformed result URLs instead of persisting untrusted domains", async () => {
    const result = await persistSearchCandidates("bad url", {
      results: [
        {
          provider: "brave",
          title: "Bad result",
          url: "javascript:alert(1)",
          domain: "invalid",
          snippet: "invalid",
          query: "bad url",
          retrievedAt: "2026-12-05T00:00:00.000Z",
        },
      ],
      picked: null,
      providerUsed: "brave",
      providersAttempted: [],
      totalCreditsUsed: 0,
    });

    expect(updateOne).not.toHaveBeenCalled();
    expect(result.savedCount).toBe(0);
  });
});
