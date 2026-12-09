# Aeterna Tech Labs — Automation and Queue Audit

**Audit date:** 5 December 2026  
**Scope:** Worker health, dispatcher, enqueue paths, scheduler, provider pause behavior, leases, retry state and automation safety. All checks below were read-only.

## Executive result

**Overall status: FAIL.** A worker process is alive and heartbeating, but automatic enrichment is not operationally healthy. `automationEnabled` is false in Redis. Tavily is quota-exhausted after HTTP 432 and `Source.isEnabled=false`; the automation configuration derives the global automation switch from the Tavily Source record when the Redis config cache is absent. The recovery helper is present but is not called. In addition, several scheduled, source-ingestion and CSV-import paths enqueue enrichment without consulting the global automation flag or central credit guard.

## Live runtime snapshot

| Check | Observed state | Interpretation |
|---|---|---|
| Backend health | HTTP 200 | Express process answered health request |
| MongoDB | `connected` | Read-only database connection succeeded |
| Redis | `ready`, PING `PONG` | Redis was reachable |
| Worker heartbeat | Fresh; `status=ready`; PID 528018 | A worker process is alive outside LocalBridge's managed-process inventory |
| Heartbeat active queue list | 8 queues | Worker entry point reports Company Sync, three ingestion workers, website discovery, contact extraction, contact verification and analytics |
| Global automation config | `automationEnabled=false` | Main dispatcher stops before selecting records |
| Dispatcher cached state | Last recorded 5 Dec 2026 08:11:32 UTC; 19 queued | Last persisted run record predates the current worker start; paused ticks do not refresh the state |
| In-progress entity records | 134 companies, 29 businesses, 0 colleges | 163 records are in an `in_progress` outcome |
| Expired entity leases | 134 companies, 29 businesses, 0 colleges | All 163 checked `in_progress` leases had `enrichmentLeaseUntil <= now` |
| EnrichmentJob records | 5,114 total; 32 `running` | Database job state needs reconciliation; this is not proof that those jobs are currently executing |

## Queue counts

BullMQ counts are a point-in-time read. Failed-job history is bounded by each queue's `removeOnFail` retention settings and is not a lifetime error total.

| Queue | Waiting | Active | Delayed | Failed | Completed | Paused |
|---|---:|---:|---:|---:|---:|---:|
| `company-sync` | 0 | 0 | 1 | 17 | 59 | 0 |
| `gst-business-sync` | 0 | 0 | 1 | 2 | 0 | 0 |
| `local-business-discovery` | 0 | 0 | 1 | 2 | 1 | 0 |
| `college-sync` | 0 | 0 | 1 | 2 | 1 | 0 |
| `website-discovery` | 0 | 0 | 0 | 300 | 100 | 0 |
| `contact-enrichment` | 0 | 0 | 0 | 300 | 100 | 0 |
| `contact-verification` | 0 | 0 | 0 | 1 | 100 | 0 |
| `deduplication-analytics` | 0 | 0 | 5 | 4 | 10 | 0 |

The website/contact queues had no waiting or active jobs at inspection time. The maximum failed/completed counts on those queues reflect retention caps, not total job history.

## Critical finding 1 — provider quota affects global automation

Evidence:

- `Backend/src/services/providerBudget.service.ts` `getAutomationConfig()` uses `tavilySource?.isEnabled` as `automationEnabled` when rebuilding the runtime config cache.
- `markProviderQuotaExhausted()` marks the provider health record quota-exhausted and writes `Source.isEnabled=false` for that provider.
- The helper `recoverGlobalAutomationFromProviderPause()` would re-enable automation when a pause has no explicit `globalPauseReason`, but a repository search found no call-site.
- Redis currently says `automationEnabled=false`; Tavily Source currently says disabled with the HTTP 432 error; Exa/Serper remain separately marked healthy.
- `pauseAutomationOnQuotaExhausted()` invokes `markProviderQuotaExhausted("tavily", ...)`, whose database side effect creates the global coupling.

**Result: FAIL.** Provider state and global administrator pause state are not independent. A Tavily failure can stop unrelated providers' enrichment. The current tests pass but do not catch this actual source-state-to-config-cache regression.

## Critical finding 2 — global pause is bypassed by other enqueue paths

The central `runEnrichmentDispatcherTick()` checks `automationEnabled` unless called with `bypassEnabledCheck`. That guard is not consistently shared:

| Enqueue path | Evidence | Global pause / central budget guard |
|---|---|---|
| Periodic dispatcher | `services/enrichmentDispatcher.service.ts` | Checks global automation and `canSpendCredits()` |
| Scheduled analytics batch/stale/retry | `workers/analytics.worker.ts` `enqueueEligibleEntitiesSweep()` | **No global automation or central budget check** |
| Source ingestion result handling | `workers/ingestion.worker.ts` `executeSourceSync()` | Direct enqueue; no global automation check |
| Company/MCA ingestion | `workers/companySync.worker.ts` | Direct enqueue; eligibility check but no global automation check |
| Existing source CSV import | `controllers/sources.controller.ts` | Direct enqueue for first configured number of changed rows; no global automation check |
| Admin manual tick | `controllers/intelligence.controller.ts` | Explicitly passes `bypassEnabledCheck:true`; potentially intentional manual override, but should be clearly permissioned/audited |

**Result: FAIL.** A global pause only protects the central dispatcher. The same central pause/budget policy is not applied to all automatic queue producers. A queue can still receive work while the dispatcher is paused.

## Critical finding 3 — stale leases and job states

- 163 records are still labelled `in_progress` with expired leases (134 Company, 29 Business).
- 32 EnrichmentJob documents remain `running`.
- Enrichment queues showed no active/waiting jobs at the time of the snapshot.
- The dispatcher claims a 15-minute lease and checks expired leases for eligibility. The current state implies previous work did not finish/clear all corresponding document/job state.

**Result: FAIL.** Stale state is observable and needs a controlled recovery procedure. Do not bulk-clear leases or mark jobs completed until each job/entity state is cross-checked and an idempotent recovery path is tested. No such recovery was run in the audit.

## Critical finding 4 — stale/misplaced scheduler records

The intended scheduler definitions in `Backend/src/queues/scheduler.ts` are MCA daily company sync plus five analytics schedules. Redis currently contains legacy repeat-job records in queues that do not match the current design:

| Queue containing old repeat job | Scheduler key | Payload/name | Why unsafe or stale |
|---|---|---|---|
| `gst-business-sync` | `daily-enrichment-batch-ist` | `scheduled-gst-business-sync`, `sourceCode=gst_sp` | Not the intended analytics queue; GST worker is dev-mock-only without mocks and there is no live bulk feed |
| `local-business-discovery` | `daily-stale-and-analytics-ist` | `scheduled-local-business`, `sourceCode=osm_extract` | Old all-India-style job has no city/district target; current worker explicitly rejects nationwide OSM polling |
| `college-sync` | `daily-source-metadata-refresh-ist` | `scheduled-college-sync`, `sourceCode=aishe` | Old AISHE schedule; current AISHE worker refuses live daily bulk API without dev mocks |

The existing cleanup code removes older IDs (`daily-gst-business-sync-ist`, `daily-local-business-discovery-ist`, `daily-college-sync-ist`) but does not remove the specific misplaced IDs above. They remain in Redis. Correctly placed analytics schedules exist separately, so this is duplication/stale configuration rather than a need to create more schedules.

**Result: FAIL.** A controlled scheduler migration/cleanup is required, but no repeat job was removed or edited in this read-only audit.

## Scheduling configuration inspected

| Intended scheduler | Queue | Time/cadence | Payload |
|---|---|---|---|
| `daily-company-sync-ist` | `company-sync` | Daily 01:00 Asia/Kolkata | MCA, ALL_INDIA, limit 50, maxPages 1 |
| `daily-enrichment-batch-ist` | `deduplication-analytics` | Daily 05:00 IST | Batch enrichment, limit 10 |
| `daily-stale-and-analytics-ist` | `deduplication-analytics` | Daily 06:00 IST | Stale verification + analytics refresh |
| `daily-source-metadata-refresh-ist` | `deduplication-analytics` | Daily 00:45 IST | Refresh MCA source metadata |
| `daily-stale-enrichment-sweep-ist` | `deduplication-analytics` | Daily 06:30 IST | Stale enrichment sweep, limit 10 |
| `periodic-failed-enrichment-retry-ist` | `deduplication-analytics` | Every 6 hours | Retry failed enrichment, limit 10 |

The scheduled MCA payload is small (50 rows/one page). The 37 regional state sync records are not evidence that the schedule completes a full nationwide snapshot.

## Recent operational evidence

- Latest inspected EnrichmentJob rows were created on 5 Dec 2026 around 08:20 UTC. Some completed via direct HTTP, others failed with Tavily extract HTTP 432.
- Recent AISHE SyncJobs failed with the explicit error that AISHE has no open daily bulk API and permitted CSV/dev fixtures should be used.
- `Source.osm_extract` had three failures; its last error states that broad automated bulk sync is disabled and a regional extract or commercial data source is required.
- `Source.tavily.consecutiveFailures` was 1,703 at snapshot; this is the source row's persisted failure counter, not a count of unique HTTP requests in the current day.

## Automation acceptance checks still missing

- One shared global pause guard on **every** automatic enqueue path.
- Provider-specific enable/pause state separate from global automation state.
- Independent budget/rate controls for each provider and extraction method.
- Recovery for expired entity leases and orphaned running EnrichmentJob documents.
- Idempotent migration/removal of repeat-job IDs from the wrong queues.
- Tests that simulate Tavily quota exhaustion while Exa/Serper and direct HTTP remain available.
- Tests that prove ingestion, scheduled sweep, CSV import and manual actions have explicit, documented pause behavior.
- Worker tests that prove no source is called by a stale scheduler payload.

## Recommended priority

Treat the global/provider coupling, enqueue guard gaps, stale leases and incorrect repeat-job records as **P0 operational issues**. Fixes require a separate approved development and maintenance phase. This audit did not restart automation, modify leases, retry jobs or change schedules.