# PHASE 14A — AUTOMATIC CONTACT DISCOVERY & ENRICHMENT AUDIT REPORT

**Date:** 2026-12-04  
**Scope:** Read-only audit of the existing automatic enrichment dispatcher, triggers, queues, workers, models, cost controls, and Intelligence Hub monitoring.  
**Rule Check:** Zero source files, `.env`, MongoDB documents, Redis keys, or queues were modified during Phase 14A.

---

## 1. What Already Works

| Component | Verified Implementation | Status |
|---|---|---|
| **Automatic Dispatcher Loop** | `Backend/src/workers/index.ts` runs `runEnrichmentDispatcherTick()` every `10s` (`ENRICHMENT_CONFIG.dispatcherIntervalMs`) with Redis lock `lock:enrichment:dispatcher`, atomic lease (`enrichmentLeaseUntil`), and fair-share `perEntityCap` across `company`, `business`, and `college`. | **Working** |
| **3-Stage BullMQ Pipeline** | `enrichmentQueues.ts` + `enrichment.worker.ts` chain `website-discovery` -> `contact-enrichment` -> `contact-verification` using colon-free job IDs (`enrich-${stagePrefix}-${entityType}-${entityId}`), retry backoff, and worker error listeners. | **Working** |
| **Ingestion Triggers** | `companySync.worker.ts`, `ingestion.worker.ts` (`company`, `business`, `college`), and `sources.controller.ts` (`importCsvDataset`) call `enqueueEntityEnrichmentPipeline()` for newly added/updated records. | **Working** |
| **Website Discovery & Fallback** | `discoverEntityWebsite` in `enrichment.service.ts` uses `searchWithProgressiveFallback` (`Exa -> Brave -> Serper -> Tavily`), rejects aggregator/directory domains, and caches results in Redis (`30d` hit / `7d` miss). | **Working** |
| **Public Contact Extraction** | `enrichEntityPublicContacts` prioritizes free direct HTTP extraction across homepage + Contact/About/Reach pages (`maxContactPages: 4`), falling back to Firecrawl and Tavily Extract only when needed, and skips personal-data harvesting. | **Working** |
| **Verification & Suppression** | `verifyAndScoreEntity` (`verification.service.ts`) runs email syntax + DNS/MX checks (`verifyEmailDomainMx`), Indian phone normalization, `SuppressionEntry` checks, and explainable lead scoring. | **Working** |

---

## 2. Gaps & Issues Identified

1. **Gap 1 — Scheduled Sweep in `analytics.worker.ts` Only Covers `Company`:**
   - `analytics.worker.ts` (`stale-enrichment-sweep` and `retry-failed-enrichment`) currently queries `Company` only, not `Business` or `College`.
2. **Gap 2 — Optional Service-Layer Auto-Dispatch Hook:**
   - `deduplication.service.ts` (`upsertCompanyRecord`, `upsertBusinessRecord`, `upsertCollegeRecord`) relies on callers or the `10s` dispatcher tick rather than an optional opt-in post-save dispatch helper when new records or website-updated records are saved.
3. **Gap 3 — Granular Verification Statuses & Branch Contact Fields (`Contact.ts`):**
   - `Contact.enrichmentStatus` currently uses `["unverified", "verified", "invalid", "suppressed"]`. Adding a backward-compatible `verificationDetail` field (`discovered`, `syntax_valid`, `domain_valid`, `mx_valid`, `phone_format_valid`, `verified_by_authorized_provider`, `invalid`, `unverified`) plus `sourceProvider`, `department`, and `branchEntityId` will satisfy Section 3 Step 7 & Section 8 without breaking existing UI/queries.
4. **Gap 4 — Per-Provider Usage & Cost Breakdown (`providerBudget.service.ts`):**
   - `providerBudget.service.ts` tracks a unified `budget:tavily:*` counter rather than per-provider (`exa`, `brave`, `serper`, `tavily`, `firecrawl`) daily counters and estimated cost per enriched organisation.
5. **Gap 5 — Granular Admin Automation Toggles & Stage Monitoring (`IntelligenceHub.tsx`):**
   - `AutomationRuntimeConfig` currently supports `automationEnabled`, `dailyCreditBudget`, `monthlyCreditBudget`, `dispatcherBatchSize`, and `concurrency`, but lacks per-category/per-stage toggles (`businessEnrichmentEnabled`, `collegeEnrichmentEnabled`, `websiteDiscoveryEnabled`, `contactExtractionEnabled`, `contactVerificationEnabled`) and stage-level queue/status metrics in the Automation Monitoring panel.

---

## 3. Proposed Phase 14 Implementation Sequence

- **Phase 14B (Automatic Triggering):** Extend `analytics.worker.ts` sweeps to include `Business` & `College`, and add safe post-upsert enrichment dispatch option in `deduplication.service.ts` / callers.
- **Phase 14C & 14D (Website Discovery & Extraction):** Verify and tune business/college query context & branch-aware page extraction.
- **Phase 14E (Normalization & Verification):** Add backward-compatible `verificationDetail`, `sourceProvider`, `department`, and `branchEntityId` to `Contact.ts` and `verification.service.ts`.
- **Phase 14F & 14G (Scheduled Reconciliation, Reliability & Budgets):** Add per-provider daily usage counters & per-stage/per-entity toggles in `providerBudget.service.ts` and `enrichmentDispatcher.service.ts`.
- **Phase 14H (Intelligence Hub Monitoring):** Surface stage metrics, provider usage, and automation toggles in `IntelligenceHub.tsx`.
- **Phase 14I (Regression & Validation):** Add comprehensive unit tests covering all 20 items in Section 14 and run full lint/build/test suite.

---

**STOPPING HERE (PHASE 14A COMPLETE).**  
Awaiting your explicit approval before implementing **Phase 14B**.
