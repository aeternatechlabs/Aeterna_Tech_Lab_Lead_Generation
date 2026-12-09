import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import {
  extractDomainSafe,
  type NormalizedSearchResult,
  type SearchOptions,
  type SearchProvider,
  type SearchProviderResponse,
} from "./searchProvider.interface";

export function normalizeExaResults(
  items: Array<{
    title?: string;
    url?: string;
    text?: string;
    highlights?: string[];
    publishedDate?: string;
  }>,
  query: string,
  requestId?: string,
): NormalizedSearchResult[] {
  const retrievedAt = new Date().toISOString();
  return items
    .filter((i) => Boolean(i.url))
    .map((i) => ({
      provider: "exa",
      title: String(i.title || ""),
      url: String(i.url),
      domain: extractDomainSafe(String(i.url)),
      snippet: Array.isArray(i.highlights) && i.highlights.length > 0
        ? i.highlights.join(" ")
        : String(i.text || "").slice(0, 400),
      extractedText: i.text ? String(i.text) : undefined,
      publishedDate: i.publishedDate,
      query,
      retrievedAt,
      requestId,
    }));
}

export const exaSearchProvider: SearchProvider = {
  name: "exa",
  isConfigured: () => Boolean(process.env.EXA_API_KEY?.trim()),
  async search(query: string, options: SearchOptions = {}): Promise<SearchProviderResponse> {
    const apiKey = process.env.EXA_API_KEY?.trim();
    if (!apiKey) {
      return {
        provider: "exa",
        status: "not_configured",
        results: [],
        creditsUsed: 0,
        durationMs: 0,
      };
    }

    const startedAt = Date.now();
    try {
      const res = await fetch("https://api.exa.ai/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          query,
          numResults: options.maxResults ?? 5,
          type: "auto",
          contents: { text: { maxCharacters: 1200 } },
        }),
        signal: AbortSignal.timeout(
          options.timeoutMs ?? ENRICHMENT_CONFIG.searchTimeoutMs,
        ),
      });

      const durationMs = Date.now() - startedAt;
      if (res.status === 401 || res.status === 403) {
        return {
          provider: "exa",
          status: "invalid_key",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Exa auth failed (HTTP ${res.status})`,
        };
      }
      if (res.status === 402) {
        return {
          provider: "exa",
          status: "quota_exhausted",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: "Exa credits exhausted (HTTP 402)",
        };
      }
      if (res.status === 429) {
        return {
          provider: "exa",
          status: "rate_limited",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: "Exa rate limited (HTTP 429)",
        };
      }
      if (!res.ok) {
        return {
          provider: "exa",
          status: "error",
          results: [],
          creditsUsed: 0,
          durationMs,
          httpStatus: res.status,
          error: `Exa search failed (HTTP ${res.status})`,
        };
      }

      const body = (await res.json()) as {
        requestId?: string;
        results?: Array<{
          title?: string;
          url?: string;
          text?: string;
          highlights?: string[];
          publishedDate?: string;
        }>;
      };
      const results = normalizeExaResults(
        Array.isArray(body.results) ? body.results : [],
        query,
        body.requestId,
      );
      return {
        provider: "exa",
        status: results.length > 0 ? "ok" : "empty",
        results,
        creditsUsed: 1,
        durationMs,
        requestId: body.requestId,
        httpStatus: res.status,
      };
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      return {
        provider: "exa",
        status: isTimeout ? "timeout" : "error",
        results: [],
        creditsUsed: 0,
        durationMs,
        error: err instanceof Error ? err.message : "Exa request failed",
      };
    }
  },
};
