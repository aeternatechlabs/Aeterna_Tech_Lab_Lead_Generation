import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import {
  extractDomainSafe,
  type NormalizedSearchResult,
  type SearchOptions,
  type SearchProvider,
  type SearchProviderResponse,
} from "./searchProvider.interface";

export function normalizeSerperResults(
  items: Array<{
    title?: string;
    link?: string;
    snippet?: string;
    date?: string;
  }>,
  query: string,
): NormalizedSearchResult[] {
  const retrievedAt = new Date().toISOString();
  return items
    .filter((i) => Boolean(i.link))
    .map((i) => ({
      provider: "serper",
      title: String(i.title || ""),
      url: String(i.link),
      domain: extractDomainSafe(String(i.link)),
      snippet: String(i.snippet || ""),
      publishedDate: i.date,
      query,
      retrievedAt,
    }));
}

export const serperSearchProvider: SearchProvider = {
  name: "serper",
  isConfigured: () => Boolean(process.env.SERPER_API_KEY?.trim()),
  async search(query: string, options: SearchOptions = {}): Promise<SearchProviderResponse> {
    const apiKey = process.env.SERPER_API_KEY?.trim();
    if (!apiKey) {
      return {
        provider: "serper",
        status: "not_configured",
        results: [],
        creditsUsed: 0,
        durationMs: 0,
      };
    }

    const startedAt = Date.now();
    try {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": apiKey,
        },
        body: JSON.stringify({
          q: query,
          num: options.maxResults ?? 5,
          gl: "in",
        }),
        signal: AbortSignal.timeout(
          options.timeoutMs ?? ENRICHMENT_CONFIG.searchTimeoutMs,
        ),
      });

      const durationMs = Date.now() - startedAt;
      if (res.status === 401 || res.status === 403) {
        return {
          provider: "serper",
          status: "invalid_key",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Serper auth failed (HTTP ${res.status})`,
        };
      }
      if (res.status === 402 || res.status === 400) {
        return {
          provider: "serper",
          status: "quota_exhausted",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Serper quota/request issue (HTTP ${res.status})`,
        };
      }
      if (res.status === 429) {
        return {
          provider: "serper",
          status: "rate_limited",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: "Serper rate limited (HTTP 429)",
        };
      }
      if (!res.ok) {
        return {
          provider: "serper",
          status: "error",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Serper search failed (HTTP ${res.status})`,
        };
      }

      const body = (await res.json()) as {
        organic?: Array<{
          title?: string;
          link?: string;
          snippet?: string;
          date?: string;
        }>;
      };
      const results = normalizeSerperResults(
        Array.isArray(body.organic) ? body.organic : [],
        query,
      );
      return {
        provider: "serper",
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
        provider: "serper",
        status: isTimeout ? "timeout" : "error",
        results: [],
        creditsUsed: 0,
        durationMs,
        error: err instanceof Error ? err.message : "Serper request failed",
      };
    }
  },
};
