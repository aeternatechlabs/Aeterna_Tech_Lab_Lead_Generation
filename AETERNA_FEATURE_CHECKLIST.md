# Aeterna Tech Labs — Feature Checklist

**Audit date:** 5 December 2026  
**Status key:** PASS = implemented and verified working; PARTIAL = present but incomplete; FAIL = present but broken; MISSING = not implemented; BLOCKED = needs credentials/approval/data; NOT TESTED = not verified; NOT APPLICABLE = not required.

`PASS` below is reserved for evidence actually checked. A source file alone is not treated as proof of runtime operation.

## A. Core platform architecture

| Feature | Status | Evidence / reason |
|---|---|---|
| React frontend served | PASS | `http://127.0.0.1:5173/` returned HTTP 200 HTML |
| TypeScript frontend check | PASS | `Frontend`: `npm run lint`, exit 0 |
| Vite production build | NOT TESTED | Not rerun in this read-only audit; earlier development phase reported success |
| Node/Express backend | PASS | `Backend/src/app.ts`, `server.ts`; local `/health` returned HTTP 200 |
| Backend TypeScript check | PASS | `Backend`: `npx tsc --noEmit`, exit 0 |
| Express API route mounting | PASS | `Backend/src/routes/index.ts` mounts auth/admin/sources/jobs/intelligence/CRM/opportunities |
| MongoDB connection | PASS | Health endpoint: `mongodb: connected`; read-only collection queries succeeded |
| Mongoose schemas | PASS | Company, Business, College, Contact, Source, SourceRecord, SyncJob, EnrichmentJob and others inspected |
| Redis connection | PASS | Health endpoint: `redis: ready`; Redis PING succeeded |
| BullMQ connection | PASS | Queue counts and scheduler metadata read successfully |
| Workers start | PARTIAL | Fresh heartbeat reports `ready` and eight active queues; job processing/recovery is not healthy |
| Scheduler starts | PARTIAL | Five analytics schedules plus MCA schedule exist; legacy schedule records remain in wrong queues |
| Authentication | PARTIAL | JWT cookie/Admin lookup middleware exists and auth unit tests pass; authenticated live session not exercised |
| Authorization | PASS | Intelligence, sources, jobs and protected CRM/opportunity routes apply `authMiddleware` and `adminMiddleware` |
| Admin dashboard | PARTIAL | Frontend/admin modules exist; complete authenticated browser workflow not tested |
| CRM | PARTIAL | CRM API routes/models/front end exist; live role and lifecycle flow not end-to-end tested |
| Intelligence Hub | PARTIAL | Hub calls database-backed company/business/college APIs; fake discovery tab remains |
| Frontend/backend communication | PARTIAL | Root API and frontend are reachable; no authenticated data-fetch flow was run |
| API discoverability | PASS | Routes and clients are present in `Backend/src/routes` and `Frontend/src/services` |

## B. Company and MCA intelligence

| Feature | Status | Evidence / reason |
|---|---|---|
| MCA data.gov.in connector | PASS | `Backend/src/integrations/dataGovMca.client.ts`; recent successful SyncJobs |
| MCA API credentials | PASS | `DATA_GOV_API_KEY` presence checked without revealing value |
| Company name/CIN | PASS | Mapping and model support; 2,841 records, 2,108 with CIN |
| LLPIN | PARTIAL | Validation/schema/dedup support; zero stored LLPIN values in snapshot |
| Registration date/status/category/class/ROC/capital/NIC | PARTIAL | Mapping fields exist; populated values not independently field-profiled in this audit |
| Registered address and state | PASS | Company records all had registeredAddress and state fields populated |
| City/PIN | FAIL | Company collection has zero `city` and zero `pincode` populated in snapshot |
| MCA source provenance | PASS | `source`, `sourceRecordId`, SourceRecord and payload hash mechanisms exist; source records linked |
| CIN/LLPIN dedup | PASS | CIN/LLPIN uniqueness indexes; zero duplicate groups found |
| Cross-source company reconciliation | PARTIAL | Company matcher uses CIN, LLPIN and source ID; source snapshots; no company license metadata recorded |
| State sync support | PASS | 37 StateSyncStatus rows and state-specific API filter configuration |
| State sync completeness | FAIL | 2,641 imported counters vs 3,738,721 reported available; many rows only 50–100 imports |
| First discovered vs registration date | PARTIAL | `discoveredAt`, `firstImportedAt`, `incorporationDate` fields exist; historical semantics need verification |
| Company contacts from MCA | NOT APPLICABLE | Source is company master data and does not provide phone/email in mapping |

## C. GST and MSME intelligence

| Feature | Status | Evidence / reason |
|---|---|---|
| GSP client architecture | PARTIAL | `gstProvider.client.ts` supports authorized single GSTIN taxpayer lookup |
| GSP credentials/config | BLOCKED | `GST_API_KEY` and `GST_PROVIDER_BASE_URL` absent |
| GSTIN syntax/checksum validation | PASS | Normalization service and tests |
| GSTIN live lookup integration | BLOCKED | Function exists but no backend call-site/route found in repository search |
| GST-to-canonical-business storage | PARTIAL | Business model and dedupe supports GSTIN, but no GSTIN populated in 227 business records |
| PAN-to-GSTIN | MISSING | No authorized PAN-to-GSTIN bulk feature or API call-site found |
| GST nationwide newly registered feed | BLOCKED | Current code and source notes explicitly define GST as single-lookup, not bulk discovery |
| Udyam API/dataset | BLOCKED | Source marked permission/manual-only; code notes no open data API; zero stored Udyam values |
| Udyam CSV/JSON mapping | PARTIAL | Business upsert accepts Udyam number; a complete source-specific dataset ingestion path not verified |
| Provider rate, quota and retention controls | PARTIAL | Rate-limit structures exist; GSP is not wired and commercial terms need verification |

## D. Nationwide local business intelligence

| Feature | Status | Evidence / reason |
|---|---|---|
| OSM connector | PASS | `osm.connector.ts` parses elements/tags and normalizes geography |
| OSM categories | PASS | Category mapping for education, healthcare, food, hospitality, industry, IT, retail and services |
| OSM node/way/relation parser | PASS | Parser accepts all three element types and center coordinates |
| OSM IDs/source URL | PASS | SourceRecordId is `type/id`; OpenStreetMap element URL preserved |
| Address/lat/long normalization | PASS | Address components and latitude/longitude bounds checked |
| State/city/PIN normalization | PARTIAL | Alias map exists; state and district consistency remains uneven in stored data |
| Regional ingestion | PARTIAL | Targeted city/district queries and regional extracts supported; public bulk nationwide polling disallowed |
| ODbL license/attribution | PASS | Connector emits ODbL-1.0 and OpenStreetMap attribution; 224/227 businesses have license metadata |
| Nationwide business population | FAIL | 227 records across 15 distinct states only |
| Parent organisation/branch handling | PARTIAL | Parent links exist for 14 businesses; branch semantics need review |
| Website/contact enrichment | PARTIAL | OSM businesses have websites/phones/addresses, plus asynchronous enrichment service |
| Google Places | BLOCKED | No key/approval; source disabled/storage-restricted; bulk import route refuses it |

## E. College and university intelligence

| Feature | Status | Evidence / reason |
|---|---|---|
| AISHE/UGC/AICTE/NIRF row normalizer | PASS | `educationDirectory.connector.ts` maps these into separate fields/source names |
| AISHE ID and AICTE ID | PARTIAL | 5 AISHE IDs and 1 AICTE ID in 84 records |
| UGC recognition/reference | PARTIAL | 1 UGC reference and 1 recognized flag/profile evidence counted in data |
| Approval vs recognition semantics | PASS | Separate `approvalStatus`, `recognitionStatus`, `ugcRecognized` fields; source-specific mapping |
| NIRF rank/category/year | PARTIAL | 2 NIRF rank values, 6 academicYear values; source data only one NIRF-origin record |
| Institution type/affiliation/campus | PARTIAL | Schema supports institution type and affiliation; robust campus/branch model not demonstrated |
| CSV import | PASS | Admin-protected CSV route and mapping functions exist; import workflow not live-executed |
| Live AISHE daily API | BLOCKED | Worker throws explicit no-open-daily-bulk-API unless dev mock; source is manual CSV only |
| Nationwide college coverage | FAIL | 84 records across 13 states only |
| Medical/pharmacy source coverage | NOT TESTED | No authoritative dedicated medical/pharmacy connector established by current evidence |

## F. Search and discovery providers

| Feature | Status | Evidence / reason |
|---|---|---|
| Exa connector | PASS | Client and registry; key present; Redis health enabled/healthy; recent success timestamp |
| Brave connector | BLOCKED | Client present but API key absent; no health state key |
| Serper connector | PASS | Client and registry; key present; Redis health enabled/healthy; recent success timestamp |
| Tavily search connector | PARTIAL | Client and registry; key present; provider health quota-exhausted after HTTP 432 |
| Tavily extract | FAIL | Extract client exists; recent failed EnrichmentJobs HTTP 432; provider disabled |
| Progressive fallback | PASS | `searchProviderManager.service.ts` uses provider order and continues on error/quota |
| Provider health/quota records | PARTIAL | Redis per-provider health exists; source `isEnabled` coupled to global automation for Tavily |
| Independent provider budgets | FAIL | Core credit budget/error counters are Tavily-centric; provider call recorder has no callers |
| Search candidate persistence | PASS | DiscoveryCandidate model/route; 5 candidates stored, all pending, Exa-sourced |
| Official domain confidence | PARTIAL | Confidence and matching code exists; no live provider requests executed in this audit |
| Search live test | NOT TESTED | No paid/provider requests were performed per audit rules |

## G. Professional platforms and opportunities

| Feature | Status | Evidence / reason |
|---|---|---|
| LinkedIn platform connector | BLOCKED | Source is permission_required/profile URL reference only; no approved client/API adapter |
| Upwork connector | BLOCKED | No Upwork adapter or credentials; official API requires developer registration/key review and current Upwork support guidance says commercial use is unsupported |
| Fiverr connector | MISSING | No Fiverr API client; official Fiverr MCP supports seller discovery, not general client project feed |
| Clutch | BLOCKED | No connector; partner/licensed directory access must be confirmed |
| Wellfound | BLOCKED | No connector; startup/job data access and retention rights must be confirmed |
| Opportunity MongoDB models | PASS | ProjectOpportunity, OpportunitySettings and OpportunityConnector models exist |
| Manual opportunity entry | PASS | Admin opportunity page and POST endpoint exist |
| Authorized opportunity CSV | PASS | CSV parser, authorization/evidence checks, limit and deduplication exist |
| Opportunity scoring | PASS | Explainable 100-point scoring service and tests |
| Opportunity review/pipeline | PASS | Pending/qualified/rejected and separate sales stages implemented |
| Opportunity external collection | MISSING | Collection endpoint explicitly refuses because adapters are not implemented |
| Opportunity records/settings in DB | PARTIAL | Collections exist but have zero documents in snapshot |
| Opportunity inside Intelligence Hub | MISSING | Separate `/admin/opportunities` page, not an Intelligence Hub view |

## H. Website discovery, contact extraction and verification

| Feature | Status | Evidence / reason |
|---|---|---|
| Website candidate search | PASS | Search provider service ranks official domain candidates |
| Existing website detection | PASS | Entity website fields/status supported |
| Official website confidence/evidence | PARTIAL | Confidence/evidence fields and matching logic exist; false-positive rates not measured |
| Direct HTTP extraction | PARTIAL | Direct fetch extracts homepage/contact/about pages |
| Firecrawl extraction | PARTIAL | Client used by historical jobs; API key present; provider health says healthy |
| Tavily extraction | FAIL | Provider currently quota-exhausted after HTTP 432 |
| Hunter domain email | BLOCKED | Client/call-site exists; `HUNTER_API_KEY` absent |
| Public email extraction | PASS | HTML mailto/JSON-LD/text parser and placeholder filters exist; 1,477 emails stored |
| Public phone/landline extraction | PASS | Indian mobile/landline normalization and extraction; 1,869 phone-only records remain unverified |
| Contact evidence/source URL | PASS | All 3,346 contacts have `source` and `sourceUrl` populated |
| Automatic dispatch after ingestion | PARTIAL | Many ingestion/sync/CSV call-sites enqueue jobs, but pause and provider safeguards are inconsistent |
| MX validation | PARTIAL | 1,401 contacts marked verified with email; domain MX only, not mailbox existence |
| Phone ownership verification | MISSING | Phone-only records all unverified; no authorized provider validation found |
| Suppression checks | PARTIAL | Suppression service/routes exist; database contains 0 suppression entries |
| Robots policy | FAIL | Simple wildcard parser; missing/unreachable robots file is fail-open |
| SSRF/private-IP protection | FAIL | Fetch path lacks demonstrated DNS/IP allowlist and redirect revalidation |

## I. Automation, queueing and CRM

| Feature | Status | Evidence / reason |
|---|---|---|
| Dispatcher code and periodic tick | PASS | Worker calls dispatcher immediately and every configured interval |
| Global automation switch | FAIL | Current runtime Redis config `automationEnabled:false`; source/Tavily coupling confirmed |
| Tavily-only quota isolation | FAIL | Quota exhaustion sets Tavily Source `isEnabled:false`, which is read as global automationEnabled on cache miss |
| Provider recovery helper | FAIL | `recoverGlobalAutomationFromProviderPause()` has no call-site |
| Scheduled work obeys global pause | FAIL | Analytics sweeps bypass central global guard |
| Ingestion/CSV work obeys global pause | FAIL | Several source/CSV/company ingestion enqueue paths bypass global guard |
| Queue deduplication | PARTIAL | Stable job IDs and state checks exist; end-to-end idempotency not tested |
| Retry/backoff | PARTIAL | BullMQ exponential backoff and retry config exist; stale/failing job state remains |
| Worker heartbeat | PASS | Fresh Redis heartbeat reports ready and eight active queues |
| Stale lease recovery | FAIL | 163 expired entity leases and 32 `running` EnrichmentJob records |
| Scheduler registration | FAIL | Correct analytics and MCA schedules exist; four legacy schedule records in wrong queues |
| CRM entity stages/activity | PARTIAL | Company/business/college lead stage and activity API exists; 7 activities observed |
| CRM suppression/outreach separation | PARTIAL | Suppression checks exist; not all data is suppressed; no live outreach testing |

## J. Security, data and test execution

| Feature | Status | Evidence / reason |
|---|---|---|
| Admin auth and route role checks | PASS | Middleware and admin-protected route groups |
| Rate limiting | PARTIAL | Redis rate limiter exists but fails open if Redis errors |
| Secret masking | PASS | Audit only tested presence booleans; values not emitted |
| Input/URL safety | FAIL | Website extraction lacks SSRF protection; opportunity URL only validates protocol (it does not fetch) |
| Data source/licence provenance | PARTIAL | SourceRecord and business/college OSM licence fields; company license count0 |
| OSM attribution | PASS | Connector stamps attribution and ODbL marker |
| Google Places storage/activation guard | PASS | Approval + key guard; source disabled and bulk route rejects persistent import |
| Suppression controls | PARTIAL | Service exists; zero suppression entries |
| Backend unit tests | PASS | 21 files, 81 tests passed |
| Backend type check | PASS | `npx tsc --noEmit`, exit 0 |
| Frontend type check | PASS | `npm run lint`, exit 0 |
| Full production rebuild | NOT TESTED | Explicitly not run for this read-only audit |
| Live authenticated E2E | NOT TESTED | No logged-in browser test performed |

## K. Platform-wide checklist conclusions

- **Implemented and working:** health, Mongo/Redis reachability, role middleware, schemas, authoritative-ID dedup indexes, provider clients, admin APIs, CSV parser, OSM normalization/attribution, opportunity manual workflow, test suite and TypeScript checks.
- **Implemented but broken/partially working:** global enrichment isolation, scheduler cleanup, stale lease recovery, robots/SSRF protections, provider-specific budget telemetry, some manual-only source jobs and fake lead discovery UI.
- **Missing:** nationwide populated business/education feeds; phone verification; authorized platform opportunity connectors; Apify integration; opportunity view inside the Intelligence Hub; end-to-end live authenticated coverage test.
- **Blocked:** LinkedIn, Upwork, GST GSP, Udyam, Google Places, Hunter, Brave and any licensed directory requiring provider approvals or credentials.

## L. What was deliberately not tested

No live search or extract provider calls, no GSP verification request, no external platform request, no Google Places/Apify execution, no nationwide import, no queue retry, no schedule removal, no DB migration, no automation tick bypass, no production record update and no API credential values read.