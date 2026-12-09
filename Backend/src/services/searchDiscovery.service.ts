import {
  type ScoredWebsiteCandidate,
  type TavilySearchResultItem,
} from "../integrations/tavily.client";
import type { SearchProviderName } from "../integrations/searchProvider.interface";
import { searchWithProgressiveFallback } from "./searchProviderManager.service";

export interface WebsiteDiscoverySearchInput {
  entityName: string;
  locationHint: string;
  identifiers?: string[];
}

export interface WebsiteDiscoverySearchResult {
  results: TavilySearchResultItem[];
  picked: ScoredWebsiteCandidate | null;
  providerUsed: SearchProviderName | null;
  totalCreditsUsed: number;
  durationMs: number;
}

export interface SearchDiscoveryRequest {
  query: string;
  entityName?: string;
  identifiers?: string[];
}

export async function runSearchDiscovery(input: SearchDiscoveryRequest) {
  const startedAt = Date.now();
  const result = await searchWithProgressiveFallback({
    query: input.query,
    entityName: input.entityName || input.query,
    identifiers: input.identifiers || [],
  });

  return {
    ...result,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * Search-only stage for official website discovery.
 *
 * This service deliberately does not read or write canonical organisation
 * records, persist contacts, or perform website extraction. It returns
 * normalized search evidence for the enrichment workflow to consume.
 */
export async function searchOfficialWebsiteCandidates(
  input: WebsiteDiscoverySearchInput,
): Promise<WebsiteDiscoverySearchResult> {
  const startedAt = Date.now();
  const results: TavilySearchResultItem[] = [];
  let totalCreditsUsed = 0;

  const primary = await searchWithProgressiveFallback({
    query: `"${input.entityName}" official website India`,
    entityName: input.entityName,
    identifiers: input.identifiers,
  });

  totalCreditsUsed += primary.totalCreditsUsed;
  results.push(
    ...primary.results.map((result) => ({
      title: result.title,
      url: result.url,
      content: result.extractedText || result.snippet,
    })),
  );

  let picked = primary.picked;
  let providerUsed = primary.providerUsed;

  if (!picked || picked.confidence < 0.65) {
    const secondary = await searchWithProgressiveFallback({
      query: `"${input.entityName}" contact email phone ${input.locationHint}`,
      entityName: input.entityName,
      identifiers: input.identifiers,
    });

    totalCreditsUsed += secondary.totalCreditsUsed;
    results.push(
      ...secondary.results.map((result) => ({
        title: result.title,
        url: result.url,
        content: result.extractedText || result.snippet,
      })),
    );

    if (
      secondary.picked &&
      (!picked || secondary.picked.confidence > picked.confidence)
    ) {
      picked = secondary.picked;
      providerUsed = secondary.providerUsed;
    }
  }

  return {
    results,
    picked,
    providerUsed,
    totalCreditsUsed,
    durationMs: Date.now() - startedAt,
  };
}
