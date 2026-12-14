import { UnrecoverableError } from "bullmq";
import { normalizeOrganisationName } from "../services/normalization.service";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import {
  canSpendCredits,
  isProviderAvailable,
  markProviderQuotaExhausted,
  markProviderSuccess,
  recordCreditsUsed,
  recordProviderError,
} from "../services/providerBudget.service";
import {
  extractDomainSafe,
  type SearchOptions,
  type SearchProvider,
  type SearchProviderResponse,
} from "./searchProvider.interface";
import { validatePublicHttpUrl } from "../utils/safeHttp";

const DIRECTORY_AGGREGATOR_HOSTS = new Set([
  "zaubacorp.com",
  "tofler.in",
  "thecompanycheck.com",
  "instafinancials.com",
  "indiacos.com",
  "filesure.in",
  "tracxn.com",
  "falconebiz.com",
  "indiafilings.com",
  "cleartax.in",
  "vakilsearch.com",
  "companyvakil.com",
  "quickcompany.in",
  "allindiaitr.com",
  "corpository.com",
  "connect2india.com",
  "fundoodata.com",
  "easyleadz.com",
  "dnb.com",
  "zoominfo.com",
  "crunchbase.com",
  "signalhire.com",
  "apollo.io",
  "rocketreach.co",
  "pitchbook.com",
  "bloomberg.com",
  "kompass.com",
  "justdial.com",
  "indiamart.com",
  "exportersindia.com",
  "sulekha.com",
  "tradeindia.com",
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "ambitionbox.com",
  "glassdoor.co.in",
  "wikipedia.org",
  "tavily.com",
  "siliconvalleyinvestclub.com",
  "yahoo.com",
  "moneycontrol.com",
  "economictimes.indiatimes.com",
  "livemint.com",
  "business-standard.com",
  "reuters.com",
  "forbes.com",
  "mca.gov.in",
  "companydetails.in",
  "inspex.in",
  "weedoo.in",
  "mycorporateinfo.com",
  "corporatedir.com",
  "insiderbiz.in",
  "startupcaservices.com",
  "qorpiq.com",
  "wisebooks.in",
  "addressadda.com",
  "charteredone.com",
  "pvtltdcompany.in",
  "cbinsights.com",
  "comingsoon.com",
  "comingsoon.net",
  "comingsoon.org",
  "underconstruction.com",
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "placeholder.com",
  "yourdomain.com",
  "yourdomainhere.com",
  "domain.com",
  "website.com",
  "mysite.com",
  "sample.com",
  "none.com",
  "na.com",
  "null.com",
  "n-a.com",
  "godaddy.com",
  "wixsite.com",
]);

export interface TavilySearchResultItem {
  title: string;
  url: string;
  content: string;
  score?: number;
}

export interface ScoredWebsiteCandidate {
  item: TavilySearchResultItem;
  origin: string;
  domain: string;
  confidence: number;
  verified: boolean;
  evidence: string;
}

export function isAggregatorHost(hostname: string): boolean {
  const host = hostname.replace(/^www\./i, "").toLowerCase();
  if (!host) return true;
  if (DIRECTORY_AGGREGATOR_HOSTS.has(host)) return true;
  return Array.from(DIRECTORY_AGGREGATOR_HOSTS).some((agg) =>
    host.endsWith(`.${agg}`),
  );
}

const DIRECTORY_PATH_REGEX =
  /\/(legal-entities|company-profile|company-details|director-details|cin-search|business-directory)\//i;
const DIRECTORY_TITLE_REGEX =
  /\b(directors?\s*&\s*shareholders|financials?\s*&\s*directors|company\s+master\s+data|cin\s+details|roc\s+details|credit\s+report)\b/i;

export function isDirectoryOrAggregatorResult(
  parsedUrl: URL,
  title = "",
  content = "",
): boolean {
  const host = parsedUrl.hostname.replace(/^www\./i, "").toLowerCase();
  if (isAggregatorHost(host)) return true;
  if (DIRECTORY_PATH_REGEX.test(parsedUrl.pathname)) return true;
  if (DIRECTORY_TITLE_REGEX.test(`${title} ${content.slice(0, 200)}`)) return true;
  return false;
}

export function pickOfficialWebsiteWithConfidence(
  results: TavilySearchResultItem[],
  entityName = "",
  identifiers: string[] = [],
): ScoredWebsiteCandidate | null {
  const nameTokens = normalizeOrganisationName(entityName)
    .split(" ")
    .filter((t) => t.length >= 3);
  const cleanIdentifiers = identifiers
    .map((id) => id.trim().toUpperCase())
    .filter((id) => id.length >= 6);

  let best: ScoredWebsiteCandidate | null = null;

  for (const item of results) {
    try {
      const parsed = new URL(item.url);
      const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
      if (isDirectoryOrAggregatorResult(parsed, item.title, item.content)) continue;
      if (parsed.pathname.toLowerCase().endsWith(".pdf")) continue;

      const domainLabel = host.split(".")[0] || "";
      const titleLower = (item.title || "").toLowerCase();
      const contentUpper = `${item.title || ""} ${item.content || ""}`.toUpperCase();

      let confidence = 0.45;
      const evidenceParts: string[] = [];

      const matchedDomainTokens = nameTokens.filter((t) =>
        domainLabel.includes(t),
      );
      const matchedTitleTokens = nameTokens.filter((t) =>
        titleLower.includes(t),
      );
      const matchedIdentifier = cleanIdentifiers.find((id) =>
        contentUpper.includes(id),
      );

      if (matchedDomainTokens.length > 0) {
        confidence += Math.min(0.45, matchedDomainTokens.length * 0.25);
        evidenceParts.push(`domain matched [${matchedDomainTokens.join(", ")}]`);
      } else if (matchedTitleTokens.length > 0) {
        confidence += Math.min(0.25, matchedTitleTokens.length * 0.15);
        evidenceParts.push(`title matched [${matchedTitleTokens.join(", ")}]`);
      }

      if (matchedIdentifier) {
        confidence += 0.15;
        evidenceParts.push(`identifier matched (${matchedIdentifier})`);
      }

      if (host.endsWith(".in") || host.endsWith(".co.in") || host.endsWith(".com")) {
        confidence += 0.05;
      }

      const finalConfidence = Math.min(0.98, Number(confidence.toFixed(2)));
      const verified =
        (matchedDomainTokens.length > 0 && finalConfidence >= 0.7) ||
        Boolean(matchedIdentifier && finalConfidence >= 0.7);

      const candidate: ScoredWebsiteCandidate = {
        item,
        origin: parsed.origin,
        domain: host,
        confidence: finalConfidence,
        verified,
        evidence:
          evidenceParts.length > 0
            ? evidenceParts.join("; ")
            : `non-aggregator host ${host}`,
      };

      if (!best || candidate.confidence > best.confidence) {
        best = candidate;
      }
    } catch {
      continue;
    }
  }

  return best;
}

export function pickOfficialWebsiteFromSearchResults(
  results: TavilySearchResultItem[],
  entityName = "",
): TavilySearchResultItem | null {
  return pickOfficialWebsiteWithConfidence(results, entityName)?.item ?? null;
}

export async function searchTavily(
  query: string,
  maxResults = 5,
): Promise<{
  results: TavilySearchResultItem[];
  creditsUsed: number;
}> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is missing from environment variables.");
  }

  if (!(await isProviderAvailable("tavily"))) {
    throw new UnrecoverableError("Tavily quota exhausted or disabled.");
  }

  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: maxResults,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(ENRICHMENT_CONFIG.searchTimeoutMs),
  });

  if (response.status === 429 || response.status >= 500) {
    const msg = `Tavily temporary failure (HTTP ${response.status}) — eligible for retry`;
    await recordProviderError(msg);
    throw new Error(msg);
  }

  if (!response.ok) {
    const msg = `Tavily search permanent failure (HTTP ${response.status})`;
    await recordProviderError(msg);
    if (response.status === 432 || response.status === 433) {
      await markProviderQuotaExhausted("tavily", msg);
    }
    throw new UnrecoverableError(msg);
  }

  const data = (await response.json()) as {
    results?: TavilySearchResultItem[];
  };

  await recordCreditsUsed(1);
  await markProviderSuccess("tavily");
  return {
    results: Array.isArray(data.results) ? data.results : [],
    creditsUsed: 1,
  };
}

export function extractSocialProfilesFromSearchResults(
  results: TavilySearchResultItem[],
  entityName = "",
): string[] {
  const nameTokens = normalizeOrganisationName(entityName)
    .split(" ")
    .filter((t) => t.length >= 3);
  const socialHosts = [
    "linkedin.com",
    "facebook.com",
    "instagram.com",
    "justdial.com",
    "indiamart.com",
  ];
  const matched: string[] = [];
  for (const item of results) {
    try {
      const parsed = new URL(item.url);
      const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
      if (!socialHosts.some((s) => host === s || host.endsWith(`.${s}`))) {
        continue;
      }
      const haystack = `${item.title || ""} ${item.url}`.toLowerCase();
      const tokenMatch =
        nameTokens.length === 0 || nameTokens.some((t) => haystack.includes(t));
      if (tokenMatch && !matched.includes(item.url)) {
        matched.push(item.url);
      }
    } catch {
      continue;
    }
  }
  return matched.slice(0, 3);
}

export interface TavilyExtractResultItem {
  url: string;
  raw_content?: string;
}

export async function extractWithTavily(urls: string[]): Promise<{
  results: TavilyExtractResultItem[];
  creditsUsed: number;
}> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey || urls.length === 0) {
    return { results: [], creditsUsed: 0 };
  }

  if (!(await isProviderAvailable("tavily"))) {
    return { results: [], creditsUsed: 0 };
  }

  const validatedUrls = await Promise.all(urls.map(async (url) =>
    (await validatePublicHttpUrl(url)) ? url : null,
  ));
  const safeUrls = validatedUrls
    .filter((url): url is string => url !== null)
    .slice(0, ENRICHMENT_CONFIG.maxContactPages);
  if (safeUrls.length === 0) return { results: [], creditsUsed: 0 };

  const response = await fetch("https://api.tavily.com/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      urls: safeUrls,
      extract_depth: "basic",
    }),
    signal: AbortSignal.timeout(ENRICHMENT_CONFIG.extractTimeoutMs),
  });

  if (response.status === 429 || response.status >= 500) {
    const msg = `Tavily extract temporary failure (HTTP ${response.status}) — eligible for retry`;
    await recordProviderError(msg);
    throw new Error(msg);
  }

  if (!response.ok) {
    const msg = `Tavily extract failed (HTTP ${response.status})`;
    await recordProviderError(msg);
    if (response.status === 432 || response.status === 433) {
      await markProviderQuotaExhausted("tavily", msg);
      return { results: [], creditsUsed: 0 };
    }
    if (response.status === 401 || response.status === 403) {
      throw new UnrecoverableError(msg);
    }
    return { results: [], creditsUsed: 0 };
  }

  const data = (await response.json()) as {
    results?: TavilyExtractResultItem[];
  };
  const results = Array.isArray(data.results) ? data.results : [];
  const creditsUsed = results.length > 0 ? 1 : 0;
  if (creditsUsed > 0) {
    await recordCreditsUsed(creditsUsed);
  }
  await markProviderSuccess("tavily");
  return {
    results,
    creditsUsed,
  };
}

export const tavilySearchProvider: SearchProvider = {
  name: "tavily",
  isConfigured: () => Boolean(process.env.TAVILY_API_KEY?.trim()),
  async search(query: string, options: SearchOptions = {}): Promise<SearchProviderResponse> {
    if (!process.env.TAVILY_API_KEY?.trim()) {
      return {
        provider: "tavily",
        status: "not_configured",
        results: [],
        creditsUsed: 0,
        durationMs: 0,
      };
    }

    const budget = await canSpendCredits(1);
    if (!budget.allowed) {
      return {
        provider: "tavily",
        status: "quota_exhausted",
        results: [],
        creditsUsed: 0,
        durationMs: 0,
        error: budget.reason || "Tavily budget exhausted",
      };
    }

    const startedAt = Date.now();
    try {
      const res = await searchTavily(query, options.maxResults ?? 5);
      const retrievedAt = new Date().toISOString();
      return {
        provider: "tavily",
        status: res.results.length > 0 ? "ok" : "empty",
        results: res.results.map((r) => ({
          provider: "tavily",
          title: r.title || "",
          url: r.url,
          domain: extractDomainSafe(r.url),
          snippet: r.content || "",
          query,
          retrievedAt,
        })),
        creditsUsed: res.creditsUsed,
        durationMs: Date.now() - startedAt,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tavily search failed";
      const isQuota = msg.includes("432") || msg.includes("433");
      const isRate = msg.includes("429");
      return {
        provider: "tavily",
        status: isQuota ? "quota_exhausted" : isRate ? "rate_limited" : "error",
        results: [],
        creditsUsed: 0,
        durationMs: Date.now() - startedAt,
        error: msg,
      };
    }
  },
};
