export const ENRICHMENT_CONFIG = {
  concurrency: Math.max(1, Number(process.env.ENRICHMENT_CONCURRENCY || 3)),
  batchSize: Math.max(1, Number(process.env.ENRICHMENT_BATCH_SIZE || 10)),
  maxAutoPerSync: Math.max(
    0,
    Number(process.env.ENRICHMENT_MAX_AUTO_PER_SYNC || 5),
  ),
  noContactCooldownDays: Math.max(
    1,
    Number(process.env.ENRICHMENT_NO_CONTACT_COOLDOWN_DAYS || 14),
  ),
  staleAfterDays: Math.max(
    1,
    Number(process.env.ENRICHMENT_STALE_DAYS || 30),
  ),
  searchTimeoutMs: Math.max(
    5_000,
    Number(process.env.ENRICHMENT_SEARCH_TIMEOUT_MS || 20_000),
  ),
  extractTimeoutMs: Math.max(
    5_000,
    Number(process.env.ENRICHMENT_EXTRACT_TIMEOUT_MS || 20_000),
  ),
  retryAttempts: Math.max(1, Number(process.env.ENRICHMENT_RETRY_ATTEMPTS || 3)),
  backoffDelayMs: Math.max(
    500,
    Number(process.env.ENRICHMENT_BACKOFF_DELAY_MS || 3_000),
  ),
  maxContactPages: Math.max(
    1,
    Number(process.env.ENRICHMENT_MAX_CONTACT_PAGES || 4),
  ),
  automationEnabled: process.env.ENRICHMENT_AUTOMATION_ENABLED !== "false",
  dispatcherIntervalMs: Math.max(
    5_000,
    Number(process.env.ENRICHMENT_DISPATCHER_INTERVAL_MS || 10_000),
  ),
  dispatcherBatchSize: Math.max(
    1,
    Number(process.env.ENRICHMENT_DISPATCHER_BATCH_SIZE || 25),
  ),
  maxWaitingJobs: Math.max(
    10,
    Number(process.env.ENRICHMENT_MAX_WAITING_JOBS || 500),
  ),
  leaseDurationMs: Math.max(
    60_000,
    Number(process.env.ENRICHMENT_LEASE_MS || 15 * 60 * 1000),
  ),
  dailyCreditBudget: Math.max(
    1,
    Number(process.env.TAVILY_DAILY_CREDIT_BUDGET || 2000),
  ),
  monthlyCreditBudget: Math.max(
    1,
    Number(process.env.TAVILY_MONTHLY_CREDIT_BUDGET || 20000),
  ),
  tavilyMaxRpm: Math.max(
    10,
    Number(process.env.TAVILY_MAX_RPM || 50),
  ),
  websiteCacheSuccessTtlSec: 30 * 24 * 60 * 60,
  websiteCacheMissTtlSec: 7 * 24 * 60 * 60,
  maxHttpResponseBytes: 1_500_000,
} as const;

export type EnrichmentOutcomeState =
  | "pending"
  | "in_progress"
  | "completed_with_contacts"
  | "completed_website_only"
  | "completed_no_contacts"
  | "failed_provider"
  | "failed_extraction";
