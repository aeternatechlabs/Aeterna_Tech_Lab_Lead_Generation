import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import {
  isProviderAvailable,
  markProviderQuotaExhausted,
  markProviderSuccess,
} from "../services/providerBudget.service";
import { incrementRateWindow } from "../utils/redisCache";
import { validatePublicHttpUrl } from "../utils/safeHttp";

export interface FirecrawlScrapeResult {
  url: string;
  markdown?: string;
  html?: string;
  creditsUsed: number;
}

export function isFirecrawlConfigured(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY?.trim());
}

/**
 * Scrapes selected URLs via Firecrawl /v1/scrape with bounded concurrency and rate limits.
 * Used only as a fallback when direct HTTP extraction finds no contacts.
 */
export async function scrapeUrlsWithFirecrawl(urls: string[]): Promise<{
  results: FirecrawlScrapeResult[];
  creditsUsed: number;
  error?: string;
}> {
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey || urls.length === 0) {
    return { results: [], creditsUsed: 0 };
  }
  if (!(await isProviderAvailable("firecrawl"))) {
    return {
      results: [],
      creditsUsed: 0,
      error: "Firecrawl quota exhausted or disabled.",
    };
  }

  const validatedUrls = await Promise.all(urls.map(async (url) =>
    (await validatePublicHttpUrl(url)) ? url : null,
  ));
  const cappedUrls = validatedUrls
    .filter((url): url is string => url !== null)
    .slice(0, Math.min(3, ENRICHMENT_CONFIG.maxContactPages));
  const results: FirecrawlScrapeResult[] = [];
  let creditsUsed = 0;

  for (const url of cappedUrls) {
    const rate = await incrementRateWindow("ratelimit:firecrawl:min", 60);
    if (rate.count > 10) {
      return {
        results,
        creditsUsed,
        error: "Firecrawl rate limit reached (10 rpm).",
      };
    }

    try {
      const res = await fetch("https://api.firecrawl.dev/v1/scrape", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          url,
          formats: ["html", "markdown"],
          onlyMainContent: false,
        }),
        signal: AbortSignal.timeout(ENRICHMENT_CONFIG.extractTimeoutMs),
      });

      if (!res.ok) {
        if (res.status === 402) {
          const msg = `Firecrawl quota exhausted (HTTP ${res.status})`;
          await markProviderQuotaExhausted("firecrawl", msg);
          return { results, creditsUsed, error: msg };
        }
        if (res.status === 429) {
          return {
            results,
            creditsUsed,
            error: `Firecrawl stopped (HTTP ${res.status})`,
          };
        }
        continue;
      }

      const body = (await res.json()) as {
        success?: boolean;
        data?: { markdown?: string; html?: string };
      };
      if (body.success && body.data) {
        creditsUsed += 1;
        await markProviderSuccess("firecrawl");
        results.push({
          url,
          markdown: body.data.markdown,
          html: body.data.html,
          creditsUsed: 1,
        });
      }
    } catch {
      continue;
    }
  }

  return { results, creditsUsed };
}
