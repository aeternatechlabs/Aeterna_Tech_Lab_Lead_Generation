import { describe, expect, it, vi, beforeEach } from "vitest";

const {
  mockFindById,
  mockUpdateOne,
  mockContactFind,
  mockContactFindOne,
  mockContactCreate,
  mockEnrichmentJobCreate,
} = vi.hoisted(() => ({
  mockFindById: vi.fn(),
  mockUpdateOne: vi.fn().mockResolvedValue({ acknowledged: true }),
  mockContactFind: vi.fn().mockReturnValue({
    select: () => ({ lean: vi.fn().mockResolvedValue([]) }),
  }),
  mockContactFindOne: vi.fn().mockReturnValue({
    lean: vi.fn().mockResolvedValue(null),
  }),
  mockContactCreate: vi.fn().mockResolvedValue({ _id: "contact-1" }),
  mockEnrichmentJobCreate: vi.fn().mockResolvedValue({ _id: "job-1" }),
}));

vi.mock("../src/models/Business", () => ({
  Business: {
    findById: mockFindById,
    updateOne: mockUpdateOne,
  },
}));

vi.mock("../src/models/Company", () => ({
  Company: {
    findById: mockFindById,
    updateOne: mockUpdateOne,
  },
}));

vi.mock("../src/models/College", () => ({
  College: {
    findById: mockFindById,
    updateOne: mockUpdateOne,
  },
}));

vi.mock("../src/models/Contact", () => ({
  Contact: {
    find: mockContactFind,
    findOne: mockContactFindOne,
    create: mockContactCreate,
  },
}));

vi.mock("../src/models/EnrichmentJob", () => ({
  EnrichmentJob: {
    create: mockEnrichmentJobCreate,
  },
}));

import { enrichBusinessEmail } from "../src/services/emailEnrichment.service";

function makeLeadDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: "6b1500746ed3566d3af919fe",
    name: "Acme Robotics Pvt Ltd",
    website: "https://acmerobotics.in",
    city: "Pune",
    state: "Maharashtra",
    category: "Technology",
    emailEnrichmentStatus: "pending",
    ...overrides,
  };
}

describe("Sequential Email Enrichment (Tavily First -> Hunter Fallback)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindById.mockReturnValue({
      lean: vi.fn().mockResolvedValue(makeLeadDoc()),
    });
    mockContactFind.mockReturnValue({
      select: () => ({ lean: vi.fn().mockResolvedValue([]) }),
    });
    mockContactFindOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    });
  });

  it("1. Tavily finds an email -> Hunter is NOT called", async () => {
    const tavilySearch = vi.fn().mockResolvedValue({
      status: "ok",
      creditsUsed: 1,
      results: [
        {
          title: "Contact Acme Robotics",
          url: "https://acmerobotics.in/contact",
          snippet: "Reach us at hello@acmerobotics.in for business enquiries.",
        },
      ],
    });
    const hunterDomainSearch = vi.fn();

    const res = await enrichBusinessEmail({
      entityType: "business",
      entityId: "6b1500746ed3566d3af919fe",
      deps: { tavilySearch, hunterDomainSearch },
    });

    expect(res.status).toBe("email_found");
    expect(res.source).toBe("tavily");
    expect(res.emails).toContain("hello@acmerobotics.in");
    expect(res.hunterCreditsUsed).toBe(0);
    expect(tavilySearch).toHaveBeenCalledTimes(1);
    expect(hunterDomainSearch).not.toHaveBeenCalled();
    expect(mockContactCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "hello@acmerobotics.in",
        source: "tavily",
      }),
    );
  });

  it("2 & 3. Tavily finds no email -> Hunter is called and email saved with Hunter source", async () => {
    const tavilySearch = vi.fn().mockResolvedValue({
      status: "empty",
      creditsUsed: 1,
      results: [],
    });
    const tavilyExtract = vi.fn().mockResolvedValue({
      results: [],
      creditsUsed: 0,
    });
    const hunterDomainSearch = vi.fn().mockResolvedValue({
      emails: [
        {
          email: "sales@acmerobotics.in",
          type: "generic",
          confidence: 0.92,
          verificationStatus: "verified",
        },
      ],
      creditsUsed: 1,
      httpStatus: 200,
    });

    const res = await enrichBusinessEmail({
      entityType: "business",
      entityId: "6b1500746ed3566d3af919fe",
      deps: { tavilySearch, tavilyExtract, hunterDomainSearch },
    });

    expect(tavilySearch).toHaveBeenCalledTimes(1);
    expect(hunterDomainSearch).toHaveBeenCalledWith("acmerobotics.in");
    expect(res.status).toBe("email_found");
    expect(res.source).toBe("hunter");
    expect(res.emails).toEqual(["sales@acmerobotics.in"]);
    expect(res.hunterCreditsUsed).toBe(1);
    expect(mockContactCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "sales@acmerobotics.in",
        source: "hunter",
        enrichmentStatus: "verified",
      }),
    );
  });

  it("4. Both Tavily and Hunter find no email -> marks email_not_found", async () => {
    const tavilySearch = vi.fn().mockResolvedValue({
      status: "empty",
      creditsUsed: 1,
      results: [],
    });
    const tavilyExtract = vi.fn().mockResolvedValue({
      results: [],
      creditsUsed: 0,
    });
    const hunterDomainSearch = vi.fn().mockResolvedValue({
      emails: [],
      creditsUsed: 0,
      httpStatus: 200,
    });

    const res = await enrichBusinessEmail({
      entityType: "business",
      entityId: "6b1500746ed3566d3af919fe",
      deps: { tavilySearch, tavilyExtract, hunterDomainSearch },
    });

    expect(res.status).toBe("email_not_found");
    expect(res.source).toBe("none");
    expect(res.emails).toEqual([]);
    expect(mockUpdateOne).toHaveBeenLastCalledWith(
      { _id: "6b1500746ed3566d3af919fe" },
      {
        $set: expect.objectContaining({
          emailEnrichmentStatus: "email_not_found",
          emailEnrichmentSource: "none",
        }),
      },
    );
  });

  it("5. Tavily API error -> marks failed and does NOT call Hunter by default", async () => {
    const tavilySearch = vi.fn().mockResolvedValue({
      status: "rate_limited",
      creditsUsed: 0,
      results: [],
      error: "Tavily rate limited (HTTP 429)",
    });
    const hunterDomainSearch = vi.fn();

    const res = await enrichBusinessEmail({
      entityType: "business",
      entityId: "6b1500746ed3566d3af919fe",
      deps: { tavilySearch, hunterDomainSearch },
    });

    expect(res.status).toBe("failed");
    expect(res.error).toMatch(/rate limited/i);
    expect(hunterDomainSearch).not.toHaveBeenCalled();
    expect(mockEnrichmentJobCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "tavily",
        status: "failed",
      }),
    );
  });

  it("6. Duplicate enrichment requests -> skips without calling Tavily or Hunter", async () => {
    mockContactFind.mockReturnValue({
      select: () => ({
        lean: vi.fn().mockResolvedValue([
          { email: "existing@acmerobotics.in", source: "tavily" },
        ]),
      }),
    });

    const tavilySearch = vi.fn();
    const hunterDomainSearch = vi.fn();

    const res = await enrichBusinessEmail({
      entityType: "business",
      entityId: "6b1500746ed3566d3af919fe",
      forceRefresh: false,
      deps: { tavilySearch, hunterDomainSearch },
    });

    expect(res.skippedDuplicate).toBe(true);
    expect(res.status).toBe("email_found");
    expect(res.emails).toEqual(["existing@acmerobotics.in"]);
    expect(tavilySearch).not.toHaveBeenCalled();
    expect(hunterDomainSearch).not.toHaveBeenCalled();
  });
});
