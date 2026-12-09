# Aeterna Tech Labs — Test and Regression Report

**Audit date:** 5 December 2026  
**Execution policy:** Safe existing tests and non-mutating checks only. No production ingestion, provider calls, queue retries or record changes.

## Executed checks

| Check | Command / action | Result | Exit code |
|---|---|---|---:|
| Backend unit test suite | `cd Backend && npm test` (`vitest run`) | 21 test files passed; **81 tests passed** | 0 |
| Backend TypeScript check | `cd Backend && npx tsc --noEmit` | Passed, no diagnostics | 0 |
| Frontend TypeScript check | `cd Frontend && npm run lint` | Passed (`tsc --noEmit`) | 0 |
| Editor diagnostics | LocalBridge workspace diagnostics, errors only | `diagnostics: []` | n/a |
| Backend health | GET `http://127.0.0.1:3000/health` | HTTP 200; MongoDB connected; Redis ready; Redis ping 0 ms reported | 0 |
| Frontend dev root | GET `http://127.0.0.1:5173/` | HTTP 200; HTML served | 0 |
| MongoDB connection/read-only aggregates | Mongo client with `autoIndex=false`, `autoCreate=false` | Connected; counts, group stats and indexes read | 0 |
| Redis connection and queue inspection | Redis PING; BullMQ `getJobCounts` and `getJobSchedulers` | PONG; queue counts and scheduler records read | 0 |
| Worker heartbeat | Redis GET/TTL of worker heartbeat | Fresh heartbeat, ready, eight active queues | 0 |

The backend test list included `projectOpportunity.test.ts` (4 tests) and `opportunityConnector.test.ts` (3 tests), along with the existing auth, quota, scheduler, source readiness, normalization, ingestion and discovery tests.

## What was not run

| Test | Status | Reason |
|---|---|---|
| Backend production build | NOT TESTED in this audit | Master audit explicitly says do not rebuild; a previous development phase ran it but it is not counted as a current audit run |
| Frontend production build | NOT TESTED in this audit | Same read-only/no-rebuild constraint; a previous development phase ran Vite build |
| Frontend unit/integration tests | MISSING | No Frontend test script or frontend test files were found in the current inventory |
| Authenticated admin API workflow | NOT TESTED | No authenticated browser session was used |
| Frontend-to-Mongo data display E2E | NOT TESTED | Local roots were reachable, but authenticated list/detail flows were not executed |
| Dispatcher-to-queue live tick | NOT TESTED | Would potentially enqueue jobs or modify leases; not allowed by audit brief |
| Worker-to-provider request | NOT TESTED | Could spend credits or touch external services |
| Website extraction | NOT TESTED | Could fetch arbitrary URLs and write contacts/jobs; also SSRF risk |
| GSP/GST live test | NOT TESTED | Credentials absent; live request not authorized |
| Google Places / Apify | NOT TESTED | Explicitly not approved and disabled/missing |
| Nationwide MCA/OSM/education ingestion | NOT TESTED | Explicitly prohibited during audit |
| Queue retry / scheduler cleanup | NOT TESTED | Changes queue state and can cause external requests |
| Production data mutation/migration | NOT TESTED | Explicitly prohibited |
| Security/SSRF penetration test | NOT TESTED | No adversarial external or internal request was attempted |

## Live service results

Backend `/health` returned:

```json
{
  "success": true,
  "services": {
    "mongodb": "connected",
    "redis": "ready",
    "redisPingMs": 0
  }
}
```

The application and worker were running outside LocalBridge's managed-process list. The Redis heartbeat showed `status=ready`, a fresh last beat and eight active queues. That proves worker process liveness, not successful processing of pending enrichment work.

## Regression coverage and gaps

Existing backend tests cover authentication security, quota isolation, automation budgets, scheduler configuration, source readiness, MCA normalization and provider/CSV/discovery services. All 81 passed.

Important operational regressions were still visible despite the green unit suite:

1. Tavily Source disablement still causes global enrichment automation to become false on config-cache rebuild. Existing quota-isolation unit tests do not reproduce the live Source-to-global-config linkage.
2. Scheduled analytics sweeps and source ingestion enqueue paths do not apply the same global pause guard as the dispatcher.
3. Legacy BullMQ repeat-job records remain in queues that no longer match the scheduler code.
4. 163 entity leases are expired while 32 EnrichmentJob documents remain `running`.
5. Website fetch SSRF and fail-open robots behavior require focused security tests.
6. Frontend has no automated component/API/E2E suite, so synthetic discovery vs live candidate discovery is not guarded by a browser test.

## Recommended tests to add after approval

- Pure unit tests for global automation vs per-provider pause; assert Tavily quota exhaustion never disables Exa, Serper, direct HTTP or the global dispatcher.
- Queue-producer tests for analytics sweep, MCA/GST/OSM/education ingestion and CSV import while global pause is active.
- Tests for stale lease recovery and `EnrichmentJob` reconciliation with safe idempotent behavior.
- Scheduler migration tests enumerating expected queue/key pairs and asserting no stale scheduler keys persist.
- SSRF tests for private IPs, metadata IP, IPv6 loopback, DNS rebinding and redirect chains.
- Robots parser tests for user agents, specific paths, Allow/Disallow precedence and unreachable robots file.
- Provider budget tests that verify actual call-sites update correct provider-specific counters.
- Playwright or comparable frontend integration tests for login, Hub list/filter/details, CRM activity and opportunity pages using non-production fixtures.
- Small isolated worker integration test using fake connector responses and a disposable Mongo/Redis environment.

## Test conclusion

**Code quality baseline: PARTIAL.** Existing backend unit suite and both TypeScript checks passed. **Operational and end-to-end confidence: insufficient.** Do not call the platform production-ready solely because the unit test suite is green.