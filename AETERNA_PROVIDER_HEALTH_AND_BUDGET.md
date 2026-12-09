# Aeterna Tech Labs — Provider Health and Budget Audit

**Audit date:** 5 December 2026  
**Method:** Inspected environment-variable presence only, provider registry/clients, Redis health/counters and Mongo Source health state. No provider API request or credit-consuming action was performed.

## Provider health snapshot

| Provider | Key present | Redis/provider status | Latest evidence | Observed issue | Audit status |
|---|---|---|---|---|---|
| Exa | Yes | enabled / healthy | Last successful request 5 Dec 08:13 UTC; daily usage counter 668; monthly 1,231 | Prior `fetch failed` recorded at 07:13 UTC | PASS |
| Brave | No | no provider health key | Manager recognizes provider but `isConfigured()` will skip | No key, no live request | BLOCKED |
| Serper | Yes | enabled / healthy | Last successful 5 Dec 08:12 UTC; daily counter 52; monthly 69 | Prior `fetch failed` recorded at 07:13 UTC | PASS |
| Tavily | Yes | disabled / quota_exhausted | HTTP 432 extract failures; failure timestamp around 08:20 UTC; daily usage counter 17; monthly 1,020 | Provider is disabled and also disables global automation through Source-state coupling | FAIL |
| Firecrawl | Yes | enabled / healthy | Historical extraction records; successful health timestamp 5 Dec 08:20 UTC | Daily/monthly provider usage counter 0 despite historical Firecrawl records; call telemetry incomplete | PARTIAL |
| Direct HTTP | No provider key | Not a separate health service | Historical `official_website` contacts and extraction jobs | No provider-specific quota/cost counter; SSRF risk | PARTIAL |
| Hunter | No | Not configured | Client call-site exists in enrichment service | Missing key; no controlled provider run | BLOCKED |
| GST GSP | No | Not configured | `GST_API_KEY` and `GST_PROVIDER_BASE_URL` absent | No caller found for single-GSTIN verification function | BLOCKED |

Redis daily/monthly usage values are application-maintained counters. They are **not** guaranteed to be provider-billed credits, cash cost or invoice usage. They should not be described as actual spend without reconciliation against each provider's usage dashboard.

## Search fallback architecture

`Backend/src/services/searchProviderManager.service.ts` registers `exa`, `brave`, `serper`, `tavily` and defaults to that order (overridable with `SEARCH_PROVIDER_ORDER`). For each provider, it checks configuration and health, applies a Redis 60-per-minute window, calls the provider, records request/latency telemetry and continues after quota/auth/rate/error status. It stops early when an official-website candidate reaches confidence 0.7. This is a meaningful progressive fallback implementation.

Operationally, only Exa and Serper are currently showing healthy configured state; Brave is skipped for missing credentials; Tavily is unavailable after HTTP 432. No provider live health request was made during this audit. Five discovery candidates in MongoDB are all pending and Exa-sourced.

## Budget and quota isolation findings

### Critical: global budget/config is Tavily-centric

- `getAutomationConfig()` reads Tavily Source `isEnabled` as `automationEnabled` if the Redis automation config cache is absent.
- `getDateKeys()`, `getProviderBudgetSnapshot()` and `canSpendCredits()` use keys and configured limits named for Tavily.
- `recordProviderError()` stores generic provider errors against the Tavily Source row and increments a Tavily-named error counter.
- `markProviderQuotaExhausted(provider)` updates a provider-specific Redis health record but also sets that Source row `isEnabled=false`; Tavily therefore changes the global dispatcher setting on cache rebuild.
- `recoverGlobalAutomationFromProviderPause()` exists but was not referenced by any call-site.
- `recordProviderCall()` is defined but no callers were found in a repository search. `getPerProviderUsageToday()` reads counters that are therefore not reliably populated by this method.
- Firecrawl historical extraction does not appear in the counter totals; its usage telemetry is incomplete.

**Conclusion: FAIL.** Per-provider health exists, but provider enablement, global automation, error counters and budget accounting are not sufficiently independent. The 81 passing unit tests did not catch this live configuration coupling.

### Budget fields and limitations

- Current runtime snapshot: daily budget 2,000 and monthly budget 20,000 (configured values in Redis cache; do not interpret as rupees).
- Source registry has provider rate-limit and optional daily quota metadata, but the provider clients do not all enforce source-specific quotas from those metadata fields.
- Search manager uses a fixed Redis 60 requests/min per provider window; this is not a per-provider monthly cash budget.
- Tavily client calls `recordCreditsUsed()`. The broader Exa/Serper/Brave/Firecrawl spend paths do not use the same complete credit accounting.
- No reliable “cost per enriched organisation” metric can be computed from the current counters.

## Per-provider required controls

| Control | Current status | Missing work |
|---|---|---|
| Independent enabled/pause status | PARTIAL | Separate provider state from Source bulk-ingestion toggle and global automation |
| Daily request/credit budget | PARTIAL | Enforce against every client before each call, not only Tavily |
| Monthly cost budget | FAIL | Add currency/cost model and reconcile with billing dashboard |
| Rate limit | PARTIAL | Search manager has 60/min; extraction/Firecrawl/Hunter/GSP need distinct enforced limits |
| Request count and success/error | PARTIAL | Firecrawl/Hunter counters and some call recorders not wired consistently |
| Quota exhaustion recovery | FAIL | State transition and recovery must not alter global automation |
| Global budget | PARTIAL | Preserve administrator-wide safety budget, but separate it from any single vendor quota |
| Cost per entity | MISSING | Persist attributable cost/credits by entity, provider, workflow and date |

## No paid checks performed

The audit did not call Exa, Serper, Tavily, Firecrawl, Hunter, GSP, data.gov.in or any other paid/provider endpoint. Provider health labels and last-success values are existing runtime telemetry and may be stale. A Tavily account usage endpoint exists in code, but this endpoint was not called because it could contact the provider.

## Recommended work

1. Split global pause, provider availability, provider quota, provider credentials and source bulk-sync state.
2. Make every provider call consume a provider-specific request/credit/cost reservation and emit success/failure telemetry.
3. Do not let non-Tavily errors update Tavily's Source row.
4. Keep `recordProviderCall` and usage views consistent with actual call-sites.
5. Test provider failover and recovery using mocks first; use one approved real request only after budget and account owners authorize it.