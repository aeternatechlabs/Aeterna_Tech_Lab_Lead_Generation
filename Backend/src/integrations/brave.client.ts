import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import {
  extractDomainSafe,
  type NormalizedSearchResult,
  type SearchOptions,
  type SearchProvider,
  type SearchProviderResponse,
} from "./searchProvider.interface";

export function normalizeBraveResults(
  items: Array<{
    title?: string;
    url?: string;
    description?: string;
    page_age?: string;
  }>,
  query: string,
): NormalizedSearchResult[] {
  const retrievedAt = new Date().toISOString();
  return items
    .filter((i) => Boolean(i.url))
    .map((i) => ({
      provider: "brave",
      title: String(i.title || ""),
      url: String(i.url),
      domain: extractDomainSafe(String(i.url)),
      snippet: String(i.description || ""),
      publishedDate: i.page_age,
      query,
      retrievedAt,
    }));
}

export const braveSearchProvider: SearchProvider = {
  name: "brave",
  isConfigured: () => Boolean(process.env.BRAVE_API_KEY?.trim()),
  async search(query: string, options: SearchOptions = {}): Promise<SearchProviderResponse> {
    const apiKey = process.env.BRAVE_API_KEY?.trim();
    if (!apiKey) {
      return {
        provider: "brave",
        status: "not_configured",
        results: [],
        creditsUsed: 0,
        durationMs: 0,
      };
    }

    const startedAt = Date.now();
    try {
      const url = new URL("https://api.search.brave.com/res/v1/web/search");
      url.searchParams.set("q", query);
      url.searchParams.set("count", String(options.maxResults ?? 5));

      const res = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
          "X-Subscription-Token": apiKey,
        },
        signal: AbortSignal.timeout(
          options.timeoutMs ?? ENRICHMENT_CONFIG.searchTimeoutMs,
        ),
      });

      const durationMs = Date.now() - startedAt;
      if (res.status === 401 || res.status === 403) {
        return {
          provider: "brave",
          status: "invalid_key",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Brave auth failed (HTTP ${res.status})`,
        };
      }
      if (res.status === 429) {
        return {
          provider: "brave",
          status: "rate_limited",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: "Brave rate limited (HTTP 429)",
        };
      }
      if (!res.ok) {
        return {
          provider: "brave",
          status: "error",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Brave search failed (HTTP ${res.status})`,
        };
      }

      const body = (await res.json()) as {
        web?: {
          results?: Array<{
            title?: string;
            url?: string;
            description?: string;
            page_age?: string;
          }>;
        };
      };
      const results = normalizeBraveResults(
        Array.isArray(body.web?.results) ? body.web!.results! : [],
        query,
      );
      return {
        provider: "brave",
        status: results.length > 0 ? "ok" : "empty",
        results,
        creditsUsed: 1,
        durationMs,
        httpStatus: res.status,
      };
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      return {
        provider: "brave",
        status: isTimeout ? "timeout" : "error",
        results: [],
        creditsUsed: 0,
        durationMs,
        error: err instanceof Error ? err.message : "Brave request failed",
      };
    }
  },
};
