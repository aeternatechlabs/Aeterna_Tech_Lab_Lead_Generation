import { createHash } from "node:crypto";
import { DiscoveryCandidate } from "../models/DiscoveryCandidate";
import type { FallbackSearchSummary } from "./searchProviderManager.service";

function hashQuery(query: string): string {
  return createHash("sha256").update(query.trim().toLowerCase()).digest("hex");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^\$\{\}()|[\]\\]/g, "\\$&");
}

/** Persist search evidence without creating or modifying canonical CRM entities. */
export async function persistSearchCandidates(query: string, result: FallbackSearchSummary) {
  const queryHash = hashQuery(query);
  const pickedUrl = result.picked?.item.url;
  const retrievedAt = new Date();
  let savedCount = 0;

  for (const item of result.results) {
    let domain: string;
    try {
      const parsedUrl = new URL(item.url);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") continue;
      domain = parsedUrl.hostname.replace(/^www\./i, "").toLowerCase();
      if (!domain) continue;
    } catch {
      continue;
    }

    const isPickedWebsite = Boolean(pickedUrl && item.url === pickedUrl);
    await DiscoveryCandidate.updateOne(
      { queryHash, provider: item.provider, url: item.url },
      {
        $setOnInsert: {
          query: query.trim(),
          queryHash,
          provider: item.provider,
          title: item.title,
          url: item.url,
          domain,
          snippet: item.snippet,
          retrievedAt,
          reviewStatus: "pending",
          ...(isPickedWebsite && result.picked
            ? { confidence: result.picked.confidence }
            : {}),
          isPickedWebsite,
          rawEvidence: {
            provider: item.provider,
            title: item.title,
            url: item.url,
            domain,
            snippet: item.snippet,
          },
        },
      },
      { upsert: true },
    );
    savedCount += 1;
  }

  return { savedCount, queryHash };
}

export async function listDiscoveryCandidates(params: {
  status?: string;
  query?: string;
  page: number;
  pageSize: number;
}) {
  const filter: Record<string, unknown> = {};
  if (params.status) filter.reviewStatus = params.status;
  if (params.query) {
    const rx = new RegExp(escapeRegex(params.query), "i");
    filter.$or = [{ query: rx }, { title: rx }, { domain: rx }];
  }

  const [items, total] = await Promise.all([
    DiscoveryCandidate.find(filter)
      .sort({ isPickedWebsite: -1, confidence: -1, createdAt: -1 })
      .skip((params.page - 1) * params.pageSize)
      .limit(params.pageSize)
      .lean(),
    DiscoveryCandidate.countDocuments(filter),
  ]);

  return { items, pagination: { page: params.page, pageSize: params.pageSize, total } };
}
