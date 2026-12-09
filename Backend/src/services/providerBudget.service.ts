import mongoose from "mongoose";
import { redis } from "../config/redis";
import { ENRICHMENT_CONFIG } from "../constants/enrichment.constants";
import { Source } from "../models/Source";
import { getCacheJson, setCacheJson } from "../utils/redisCache";

const CONFIG_CACHE_KEY = "config:enrichment:automation";
const DISPATCHER_STATE_KEY = "state:enrichment:dispatcher";

export interface AutomationRuntimeConfig {
  automationEnabled: boolean;
  globalPauseReason?: string;
  globalPausedAt?: string;
  businessEnrichmentEnabled?: boolean;
  collegeEnrichmentEnabled?: boolean;
  websiteDiscoveryEnabled?: boolean;
  contactExtractionEnabled?: boolean;
  contactVerificationEnabled?: boolean;
  dailyCreditBudget: number;
  monthlyCreditBudget: number;
  dispatcherBatchSize: number;
  concurrency: number;
}

export type ProviderStatusCode =
  | "healthy"
  | "quota_exhausted"
  | "auth_error"
  | "rate_limited"
  | "error"
  | "disabled";

export interface ProviderHealthState {
  provider: string;
  enabled: boolean;
  providerStatus: ProviderStatusCode;
  quotaExhausted: boolean;
  disabledReason?: "quota_exhausted" | "auth_failure" | "manual" | "rate_limited" | "error";
  lastError?: string;
  lastSuccessfulRequest?: string;
  lastFailureAt?: string;
  nextRetryAt?: string;
  dailyUsage: number;
  monthlyUsage: number;
}

export interface ProviderBudgetSnapshot {
  dailyBudget: number;
  monthlyBudget: number;
  dailyUsedEstimate: number;
  monthlyUsedEstimate: number;
  remainingDaily: number;
  remainingMonthly: number;
  providerErrorsToday: number;
  budgetExhausted: boolean;
  accountingSource: "local_estimate";
}

function getDateKeys(now = new Date()) {
  const iso = now.toISOString();
  const dayKey = iso.slice(0, 10);
  const monthKey = iso.slice(0, 7);
  return {
    dailyRedisKey: `budget:tavily:day:${dayKey}`,
    monthlyRedisKey: `budget:tavily:month:${monthKey}`,
    errorRedisKey: `budget:tavily:errors:${dayKey}`,
  };
}

export function evaluateBudgetAllowance(params: {
  dailyUsed: number;
  monthlyUsed: number;
  dailyBudget: number;
  monthlyBudget: number;
  estimatedCredits?: number;
}): { allowed: boolean; reason?: string } {
  const needed = Math.max(0, params.estimatedCredits ?? 1);
  if (params.dailyUsed + needed > params.dailyBudget) {
    return { allowed: false, reason: "daily_budget_exhausted" };
  }
  if (params.monthlyUsed + needed > params.monthlyBudget) {
    return { allowed: false, reason: "monthly_budget_exhausted" };
  }
  return { allowed: true };
}

export async function getAutomationConfig(): Promise<AutomationRuntimeConfig> {
  const cached = await getCacheJson<AutomationRuntimeConfig>(CONFIG_CACHE_KEY);
  if (cached) return cached;

  const tavilySource =
    mongoose.connection.readyState === 1
      ? await Source.findOne({ code: "tavily" })
          .select("isEnabled rateLimitConfig")
          .lean()
      : null;

  const config: AutomationRuntimeConfig = {
    // Global automation is independent from any individual provider's enabled state.
    // Provider quota/auth switches are tracked in provider health, not this flag.
    automationEnabled: ENRICHMENT_CONFIG.automationEnabled,
    dailyCreditBudget:
      tavilySource?.rateLimitConfig?.dailyQuota ??
      ENRICHMENT_CONFIG.dailyCreditBudget,
    monthlyCreditBudget: ENRICHMENT_CONFIG.monthlyCreditBudget,
    dispatcherBatchSize: ENRICHMENT_CONFIG.dispatcherBatchSize,
    concurrency: ENRICHMENT_CONFIG.concurrency,
    businessEnrichmentEnabled: true,
    collegeEnrichmentEnabled: true,
    websiteDiscoveryEnabled: true,
    contactExtractionEnabled: true,
    contactVerificationEnabled: true,
  };

  await setCacheJson(CONFIG_CACHE_KEY, config, 300);
  return config;
}

export async function updateAutomationConfig(
  patch: Partial<AutomationRuntimeConfig>,
): Promise<AutomationRuntimeConfig> {
  const current = await getAutomationConfig();
  const nextEnabled =
    patch.automationEnabled !== undefined
      ? Boolean(patch.automationEnabled)
      : current.automationEnabled;

  const updated: AutomationRuntimeConfig = {
    automationEnabled: nextEnabled,
    globalPauseReason:
      nextEnabled
        ? undefined
        : patch.globalPauseReason !== undefined
          ? patch.globalPauseReason
          : current.globalPauseReason || "Paused by administrator",
    globalPausedAt:
      nextEnabled
        ? undefined
        : patch.globalPausedAt !== undefined
          ? patch.globalPausedAt
          : current.globalPausedAt || new Date().toISOString(),
    dailyCreditBudget:
      patch.dailyCreditBudget !== undefined
        ? Math.max(1, Number(patch.dailyCreditBudget))
        : current.dailyCreditBudget,
    monthlyCreditBudget:
      patch.monthlyCreditBudget !== undefined
        ? Math.max(1, Number(patch.monthlyCreditBudget))
        : current.monthlyCreditBudget,
    dispatcherBatchSize:
      patch.dispatcherBatchSize !== undefined
        ? Math.min(100, Math.max(1, Number(patch.dispatcherBatchSize)))
        : current.dispatcherBatchSize,
    concurrency:
      patch.concurrency !== undefined
        ? Math.min(10, Math.max(1, Number(patch.concurrency)))
        : current.concurrency,
    businessEnrichmentEnabled:
      patch.businessEnrichmentEnabled !== undefined
        ? Boolean(patch.businessEnrichmentEnabled)
        : current.businessEnrichmentEnabled ?? true,
    collegeEnrichmentEnabled:
      patch.collegeEnrichmentEnabled !== undefined
        ? Boolean(patch.collegeEnrichmentEnabled)
        : current.collegeEnrichmentEnabled ?? true,
    websiteDiscoveryEnabled:
      patch.websiteDiscoveryEnabled !== undefined
        ? Boolean(patch.websiteDiscoveryEnabled)
        : current.websiteDiscoveryEnabled ?? true,
    contactExtractionEnabled:
      patch.contactExtractionEnabled !== undefined
        ? Boolean(patch.contactExtractionEnabled)
        : current.contactExtractionEnabled ?? true,
    contactVerificationEnabled:
      patch.contactVerificationEnabled !== undefined
        ? Boolean(patch.contactVerificationEnabled)
        : current.contactVerificationEnabled ?? true,
  };

  await setCacheJson(CONFIG_CACHE_KEY, updated, 300);
  return updated;
}

export async function getProviderBudgetSnapshot(
  now = new Date(),
): Promise<ProviderBudgetSnapshot> {
  const config = await getAutomationConfig();
  const keys = getDateKeys(now);

  let dailyUsedEstimate = 0;
  let monthlyUsedEstimate = 0;
  let providerErrorsToday = 0;

  if (redis.status === "ready") {
    const [d, m, e] = await redis.mget(
      keys.dailyRedisKey,
      keys.monthlyRedisKey,
      keys.errorRedisKey,
    );
    dailyUsedEstimate = Number(d || 0);
    monthlyUsedEstimate = Number(m || 0);
    providerErrorsToday = Number(e || 0);
  }

  const remainingDaily = Math.max(0, config.dailyCreditBudget - dailyUsedEstimate);
  const remainingMonthly = Math.max(
    0,
    config.monthlyCreditBudget - monthlyUsedEstimate,
  );
  const allowance = evaluateBudgetAllowance({
    dailyUsed: dailyUsedEstimate,
    monthlyUsed: monthlyUsedEstimate,
    dailyBudget: config.dailyCreditBudget,
    monthlyBudget: config.monthlyCreditBudget,
    estimatedCredits: 1,
  });

  return {
    dailyBudget: config.dailyCreditBudget,
    monthlyBudget: config.monthlyCreditBudget,
    dailyUsedEstimate,
    monthlyUsedEstimate,
    remainingDaily,
    remainingMonthly,
    providerErrorsToday,
    budgetExhausted: !allowance.allowed,
    accountingSource: "local_estimate",
  };
}

export async function canSpendCredits(
  estimatedCredits = 2,
): Promise<{ allowed: boolean; reason?: string; snapshot: ProviderBudgetSnapshot }> {
  const snapshot = await getProviderBudgetSnapshot();
  const allowance = evaluateBudgetAllowance({
    dailyUsed: snapshot.dailyUsedEstimate,
    monthlyUsed: snapshot.monthlyUsedEstimate,
    dailyBudget: snapshot.dailyBudget,
    monthlyBudget: snapshot.monthlyBudget,
    estimatedCredits,
  });
  return { ...allowance, snapshot };
}

export async function recordCreditsUsed(credits: number): Promise<void> {
  if (credits <= 0 || redis.status !== "ready") return;
  const keys = getDateKeys();
  const amount = Math.round(credits);

  const dVal = await redis.incrby(keys.dailyRedisKey, amount);
  if (dVal === amount) await redis.expire(keys.dailyRedisKey, 48 * 3600);

  const mVal = await redis.incrby(keys.monthlyRedisKey, amount);
  if (mVal === amount) await redis.expire(keys.monthlyRedisKey, 35 * 24 * 3600);
}

export async function recordProviderError(message?: string): Promise<void> {
  if (redis.status === "ready") {
    const keys = getDateKeys();
    const val = await redis.incr(keys.errorRedisKey);
    if (val === 1) await redis.expire(keys.errorRedisKey, 48 * 3600);
  }
  if (message && mongoose.connection.readyState === 1) {
    await Source.updateOne(
      { code: "tavily" },
      { $set: { lastError: message }, $inc: { consecutiveFailures: 1 } },
    ).catch(() => undefined);
  }
}

export async function recordDispatcherRun(queuedCount: number): Promise<void> {
  await setCacheJson(
    DISPATCHER_STATE_KEY,
    {
      lastDispatcherRunAt: new Date().toISOString(),
      lastDispatcherQueued: queuedCount,
    },
    24 * 3600,
  );
}

export async function getDispatcherRunState(): Promise<{
  lastDispatcherRunAt: string | null;
  lastDispatcherQueued: number;
}> {
  const state = await getCacheJson<{
    lastDispatcherRunAt?: string;
    lastDispatcherQueued?: number;
  }>(DISPATCHER_STATE_KEY);
  return {
    lastDispatcherRunAt: state?.lastDispatcherRunAt || null,
    lastDispatcherQueued: state?.lastDispatcherQueued ?? 0,
  };
}

export interface TavilyAccountUsage {
  available: boolean;
  planCreditsUsed?: number;
  planCreditsLimit?: number;
  remainingPlanCredits?: number;
  fetchedAt?: string;
  error?: string;
}

const TAVILY_USAGE_CACHE_KEY = "cache:tavily:account_usage";

export async function fetchTavilyAccountUsage(): Promise<TavilyAccountUsage> {
  const cached = await getCacheJson<TavilyAccountUsage>(TAVILY_USAGE_CACHE_KEY);
  if (cached) return cached;

  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return { available: false, error: "TAVILY_API_KEY missing" };
  }

  try {
    const res = await fetch("https://api.tavily.com/usage", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      const result: TavilyAccountUsage = {
        available: false,
        error: `HTTP ${res.status}`,
        fetchedAt: new Date().toISOString(),
      };
      await setCacheJson(TAVILY_USAGE_CACHE_KEY, result, 10 * 60);
      return result;
    }
    const body = (await res.json()) as {
      key?: { usage?: number; limit?: number };
      account?: { plan_usage?: number; plan_limit?: number };
    };
    const used = body.account?.plan_usage ?? body.key?.usage;
    const limit = body.account?.plan_limit ?? body.key?.limit;
    const result: TavilyAccountUsage = {
      available: typeof used === "number" && typeof limit === "number",
      planCreditsUsed: typeof used === "number" ? used : undefined,
      planCreditsLimit: typeof limit === "number" ? limit : undefined,
      remainingPlanCredits:
        typeof used === "number" && typeof limit === "number"
          ? Math.max(0, limit - used)
          : undefined,
      fetchedAt: new Date().toISOString(),
    };
    await setCacheJson(TAVILY_USAGE_CACHE_KEY, result, 10 * 60);
    return result;
  } catch (err) {
    return {
      available: false,
      error: err instanceof Error ? err.message : "Usage fetch failed",
    };
  }
}

const PROVIDER_HEALTH_TTL_SEC = 30 * 24 * 60 * 60;
const ALL_ENRICHMENT_PROVIDERS = [
  "exa",
  "brave",
  "serper",
  "tavily",
  "firecrawl",
  "direct_http",
] as const;

function providerHealthKey(provider: string): string {
  return `provider:health:${provider.toLowerCase()}`;
}

export async function getProviderHealthState(
  provider: string,
): Promise<ProviderHealthState> {
  const code = provider.toLowerCase();
  const cached = await getCacheJson<ProviderHealthState>(providerHealthKey(code));
  const dayKey = new Date().toISOString().slice(0, 10);
  const monthKey = dayKey.slice(0, 7);

  let dailyUsage = 0;
  let monthlyUsage = 0;
  if (redis.status === "ready") {
    const [d1, d2, m1] = await Promise.all([
      redis.get(`stats:provider:${code}:day:${dayKey}`),
      redis.get(`budget:provider:${code}:day:${dayKey}`),
      redis.get(`budget:${code}:month:${monthKey}`),
    ]);
    dailyUsage = Math.max(Number(d1 || 0), Number(d2 || 0));
    monthlyUsage = Number(m1 || 0);
  }

  if (cached) {
    return {
      ...cached,
      dailyUsage,
      monthlyUsage,
    };
  }

  return {
    provider: code,
    enabled: true,
    providerStatus: "healthy",
    quotaExhausted: false,
    dailyUsage,
    monthlyUsage,
  };
}

export async function isProviderAvailable(provider: string): Promise<boolean> {
  const state = await getProviderHealthState(provider);
  if (state.quotaExhausted || !state.enabled) {
    return false;
  }
  if (state.nextRetryAt) {
    const retryAt = new Date(state.nextRetryAt).getTime();
    if (Number.isFinite(retryAt) && retryAt > Date.now()) return false;
  }
  return true;
}

export async function markProviderQuotaExhausted(
  provider: string,
  reason: string,
): Promise<ProviderHealthState> {
  const code = provider.toLowerCase();
  const current = await getProviderHealthState(code);
  const nowIso = new Date().toISOString();
  const updated: ProviderHealthState = {
    ...current,
    provider: code,
    enabled: false,
    providerStatus: "quota_exhausted",
    quotaExhausted: true,
    disabledReason: "quota_exhausted",
    lastError: reason,
    lastFailureAt: nowIso,
  };
  await setCacheJson(providerHealthKey(code), updated, PROVIDER_HEALTH_TTL_SEC);
  if (mongoose.connection.readyState === 1) {
    await Source.updateOne(
      { code },
      { $set: { isEnabled: false, lastError: reason } },
    ).catch(() => undefined);
  }
  await recordProviderError(`${code}: ${reason}`);
  return updated;
}

export async function markProviderSuccess(provider: string): Promise<void> {
  const code = provider.toLowerCase();
  const current = await getProviderHealthState(code);
  const updated: ProviderHealthState = {
    ...current,
    provider: code,
    enabled: true,
    providerStatus: "healthy",
    quotaExhausted: false,
    disabledReason: undefined,
    lastSuccessfulRequest: new Date().toISOString(),
  };
  await setCacheJson(providerHealthKey(code), updated, PROVIDER_HEALTH_TTL_SEC);
}

export async function markProviderFailure(
  provider: string,
  status: "auth_error" | "rate_limited" | "error",
  reason: string,
): Promise<void> {
  const code = provider.toLowerCase();
  const current = await getProviderHealthState(code);
  const now = Date.now();
  const updated: ProviderHealthState = {
    ...current,
    provider: code,
    enabled: status === "auth_error" ? false : current.enabled,
    providerStatus: status,
    disabledReason:
      status === "auth_error"
        ? "auth_failure"
        : status === "rate_limited"
          ? "rate_limited"
          : "error",
    lastError: reason,
    lastFailureAt: new Date(now).toISOString(),
    nextRetryAt:
      status === "rate_limited"
        ? new Date(now + 60_000).toISOString()
        : undefined,
  };
  await setCacheJson(providerHealthKey(code), updated, PROVIDER_HEALTH_TTL_SEC);
  await recordProviderError(`${code}: ${reason}`);
}

export async function resetProviderHealth(provider: string): Promise<ProviderHealthState> {
  const code = provider.toLowerCase();
  const fresh: ProviderHealthState = {
    provider: code,
    enabled: true,
    providerStatus: "healthy",
    quotaExhausted: false,
    dailyUsage: 0,
    monthlyUsage: 0,
  };
  await setCacheJson(providerHealthKey(code), fresh, PROVIDER_HEALTH_TTL_SEC);
  if (mongoose.connection.readyState === 1) {
    await Source.updateOne(
      { code },
      { $set: { isEnabled: true }, $unset: { lastError: "" } },
    ).catch(() => undefined);
  }
  return fresh;
}

export async function getAllProviderHealthStates(): Promise<ProviderHealthState[]> {
  return Promise.all(
    ALL_ENRICHMENT_PROVIDERS.map((p) => getProviderHealthState(p)),
  );
}

export async function pauseGlobalAutomation(reason: string): Promise<void> {
  await updateAutomationConfig({
    automationEnabled: false,
    globalPauseReason: reason,
    globalPausedAt: new Date().toISOString(),
  });
  await recordProviderError(`Global pause: ${reason}`);
}

/**
 * Legacy-safe wrapper: isolates quota exhaustion to Tavily ONLY and never
 * disables global automationEnabled.
 */
export async function pauseAutomationOnQuotaExhausted(
  reason: string,
): Promise<void> {
  await markProviderQuotaExhausted("tavily", reason);
}

/**
 * Idempotent recovery: if global automation was left disabled without an explicit
 * globalPauseReason (from the legacy Tavily 432 bug), re-enable global automation
 * while keeping Tavily disabled/quota-exhausted.
 */
export async function recoverGlobalAutomationFromProviderPause(): Promise<{
  recovered: boolean;
  config: AutomationRuntimeConfig;
}> {
  const current = await getAutomationConfig();
  if (!current.automationEnabled && !current.globalPauseReason) {
    const updated = await updateAutomationConfig({
      automationEnabled: true,
    });
    return { recovered: true, config: updated };
  }
  return { recovered: false, config: current };
}

const TRACKED_PROVIDERS = ["exa", "brave", "serper", "tavily", "firecrawl"] as const;

export async function recordProviderCall(
  provider: string,
  calls = 1,
): Promise<void> {
  if (redis.status !== "ready") return;
  const dayKey = new Date().toISOString().slice(0, 10);
  const key = `budget:provider:${provider.toLowerCase()}:day:${dayKey}`;
  await redis.incrby(key, Math.max(1, Math.round(calls)));
  await redis.expire(key, 48 * 60 * 60);
}

export async function getPerProviderUsageToday(): Promise<
  Record<string, number>
> {
  const result: Record<string, number> = {};
  for (const p of TRACKED_PROVIDERS) result[p] = 0;
  if (redis.status !== "ready") return result;

  const dayKey = new Date().toISOString().slice(0, 10);
  const values = await Promise.all(
    TRACKED_PROVIDERS.map((p) => redis.get(`budget:provider:${p}:day:${dayKey}`)),
  );
  TRACKED_PROVIDERS.forEach((p, idx) => {
    result[p] = Number(values[idx] || 0);
  });
  return result;
}
