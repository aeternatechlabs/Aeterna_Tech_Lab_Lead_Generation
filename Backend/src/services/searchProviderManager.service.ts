import { redis } from "../config/redis";
import { exaSearchProvider } from "../integrations/exa.client";
import { braveSearchProvider } from "../integrations/brave.client";
import { serperSearchProvider } from "../integrations/serper.client";
import {
  pickOfficialWebsiteWithConfidence,
  tavilySearchProvider,
  type ScoredWebsiteCandidate,
  type TavilySearchResultItem,
} from "../integrations/tavily.client";
import type {
  NormalizedSearchResult,
  SearchOptions,
  SearchProvider,
  SearchProviderName,
  SearchProviderResponse,
} from "../integrations/searchProvider.interface";
import { incrementRateWindow } from "../utils/redisCache";
import {
  isProviderAvailable,
  markProviderFailure,
  markProviderQuotaExhausted,
  markProviderSuccess,
} from "./providerBudget.service";

const PROVIDER_REGISTRY: Record<SearchProviderName, SearchProvider> = {
  exa: exaSearchProvider,
  brave: braveSearchProvider,
  serper: serperSearchProvider,
  tavily: tavilySearchProvider,
};

export function getConfiguredProviderOrder(): SearchProviderName[] {
  const raw = process.env.SEARCH_PROVIDER_ORDER;
  if (!raw?.trim()) return ["exa", "brave", "serper", "tavily"];
  const parsed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase() as SearchProviderName)
    .filter((name) => name in PROVIDER_REGISTRY);
  return parsed.length > 0 ? parsed : ["exa", "brave", "serper", "tavily"];
}

async function recordProviderTelemetry(
  provider: SearchProviderName,
  status: SearchProviderResponse["status"],
  creditsUsed: number,
  durationMs: number,
): Promise<void> {
  if (redis.status !== "ready") return;
  const dayKey = new Date().toISOString().slice(0, 10);
  const monthKey = dayKey.slice(0, 7);
  const ops: Promise<unknown>[] = [
    redis.incr(`stats:provider:${provider}:day:${dayKey}`).then((v) =>
      v === 1 ? redis.expire(`stats:provider:${provider}:day:${dayKey}`, 48 * 3600) : undefined,
    ),
  ];
  if (creditsUsed > 0) {
    ops.push(
      redis.incrby(`budget:${provider}:month:${monthKey}`, creditsUsed).then((v) =>
        v === creditsUsed
          ? redis.expire(`budget:${provider}:month:${monthKey}`, 35 * 24 * 3600)
          : undefined,
      ),
    );
  }
  if (status === "ok") {
    ops.push(
      redis.incr(`stats:provider:${provider}:ok:${dayKey}`),
      redis.lpush(`stats:provider:${provider}:latencies`, String(durationMs)),
      redis.ltrim(`stats:provider:${provider}:latencies`, 0, 99),
    );
  } else if (status !== "empty" && status !== "not_configured") {
    ops.push(redis.incr(`stats:provider:${provider}:err:${dayKey}`));
  }
  await Promise.all(ops).catch(() => undefined);
}

export interface FallbackSearchSummary {
  results: NormalizedSearchResult[];
  picked: ScoredWebsiteCandidate | null;
  providerUsed: SearchProviderName | null;
  providersAttempted: Array<{
    provider: SearchProviderName;
    status: SearchProviderResponse["status"];
    durationMs: number;
    creditsUsed: number;
  }>;
  totalCreditsUsed: number;
}

export async function searchWithProgressiveFallback(params: {
  query: string;
  entityName: string;
  identifiers?: string[];
  options?: SearchOptions;
  providersOverride?: SearchProvider[];
}): Promise<FallbackSearchSummary> {
  const providers: SearchProvider[] = params.providersOverride
    ? params.providersOverride
    : getConfiguredProviderOrder().map((name) => PROVIDER_REGISTRY[name]);

  const providersAttempted: FallbackSearchSummary["providersAttempted"] = [];
  let bestPicked: ScoredWebsiteCandidate | null = null;
  let bestProvider: SearchProviderName | null = null;
  const collectedResults: NormalizedSearchResult[] = [];
  let totalCreditsUsed = 0;

  for (const provider of providers) {
    if (!provider.isConfigured()) {
      providersAttempted.push({
        provider: provider.name,
        status: "not_configured",
        durationMs: 0,
        creditsUsed: 0,
      });
      continue;
    }

    if (!(await isProviderAvailable(provider.name))) {
      providersAttempted.push({
        provider: provider.name,
        status: "quota_exhausted",
        durationMs: 0,
        creditsUsed: 0,
      });
      continue;
    }

    const rate = await incrementRateWindow(`ratelimit:${provider.name}:min`, 60);
    if (rate.count > 60) {
      providersAttempted.push({
        provider: provider.name,
        status: "rate_limited",
        durationMs: 0,
        creditsUsed: 0,
      });
      continue;
    }

    const res = await provider.search(params.query, params.options);
    totalCreditsUsed += res.creditsUsed;
    providersAttempted.push({
      provider: provider.name,
      status: res.status,
      durationMs: res.durationMs,
      creditsUsed: res.creditsUsed,
    });
    await recordProviderTelemetry(
      provider.name,
      res.status,
      res.creditsUsed,
      res.durationMs,
    );

    if (res.status === "quota_exhausted") {
      await markProviderQuotaExhausted(
        provider.name,
        res.error || `${provider.name} quota exhausted`,
      );
      continue;
    }
    if (res.status === "invalid_key" || res.status === "rate_limited" || res.status === "error") {
      await markProviderFailure(
        provider.name,
        res.status === "invalid_key" ? "auth_error" : res.status,
        res.error || `${provider.name} returned ${res.status}`,
      );
      continue;
    }
    if (res.status === "ok") {
      await markProviderSuccess(provider.name);
    }

    if (res.results.length > 0) {
      collectedResults.push(...res.results);
      const asTavilyShape: TavilySearchResultItem[] = res.results.map((r) => ({
        title: r.title,
        url: r.url,
        content: r.extractedText || r.snippet,
      }));
      const candidate = pickOfficialWebsiteWithConfidence(
        asTavilyShape,
        params.entityName,
        params.identifiers || [],
      );

      if (candidate && (!bestPicked || candidate.confidence > bestPicked.confidence)) {
        bestPicked = candidate;
        bestProvider = provider.name;
      }

      // Stop early once we have a high-confidence official domain — avoid wasting credits
      if (bestPicked && bestPicked.confidence >= 0.7) {
        break;
      }
    }
  }

  return {
    results: collectedResults,
    picked: bestPicked,
    providerUsed: bestProvider,
    providersAttempted,
    totalCreditsUsed,
  };
}

export async function getSearchProvidersComparison() {
  const dayKey = new Date().toISOString().slice(0, 10);
  const monthKey = dayKey.slice(0, 7);
  const names: SearchProviderName[] = ["exa", "brave", "serper", "tavily"];

  const rows = await Promise.all(
    names.map(async (name) => {
      const configured = PROVIDER_REGISTRY[name].isConfigured();
      let requestsToday = 0;
      let okToday = 0;
      let errorsToday = 0;
      let monthCredits = 0;
      let avgLatencyMs = 0;

      if (redis.status === "ready") {
        const [req, ok, err, mo, lats] = await Promise.all([
          redis.get(`stats:provider:${name}:day:${dayKey}`),
          redis.get(`stats:provider:${name}:ok:${dayKey}`),
          redis.get(`stats:provider:${name}:err:${dayKey}`),
          redis.get(
            name === "tavily"
              ? `budget:tavily:month:${monthKey}`
              : `budget:${name}:month:${monthKey}`,
          ),
          redis.lrange(`stats:provider:${name}:latencies`, 0, 49),
        ]);
        requestsToday = Number(req || 0);
        okToday = Number(ok || 0);
        errorsToday = Number(err || 0);
        monthCredits = Number(mo || 0);
        if (lats.length > 0) {
          avgLatencyMs = Math.round(
            lats.reduce((s, x) => s + Number(x || 0), 0) / lats.length,
          );
        }
      }

      return {
        provider: name,
        configured,
        requestsToday,
        okToday,
        errorsToday,
        monthCredits,
        avgLatencyMs,
      };
    }),
  );

  return rows;
}
