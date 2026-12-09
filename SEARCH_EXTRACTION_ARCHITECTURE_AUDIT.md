# Search & Extraction Architecture Audit

**Project:** Aeterna Tech Labs  
**Audit type:** Phase 1 — read-only repository inspection  
**Scope:** Existing backend search, extraction, queues, shared records, CRM, monitoring and related frontend surfaces  
**Rule observed:** No application source code was modified. No providers were called and no external crawling was performed.

## 1. Executive summary

The repository already contains meaningful search/discovery and extraction/enrichment capabilities. The current implementation is not yet two cleanly independent engines: website discovery is invoked from the enrichment service and uses the shared search-provider manager; provider budget and automation settings are partly Tavily-centric; discovery ingestion and enrichment share worker startup and queue infrastructure.

The safest direction is to extract clear internal service boundaries while preserving the existing provider clients, queue names, models, endpoints and UI. Do not create replacement services or queues until the call graph and runtime behavior are tested.

## 2. Existing search and discovery

### Search providers
- `Backend/src/integrations/searchProvider.interface.ts` defines `SearchProvider`, `SearchOptions`, `NormalizedSearchResult` and provider status values.
- Provider clients exist for Exa, Brave, Serper and Tavily:
  - `Backend/src/integrations/exa.client.ts`
  - `Backend/src/integrations/brave.client.ts`
  - `Backend/src/integrations/serper.client.ts`
  - `Backend/src/integrations/tavily.client.ts`
- `Backend/src/services/searchProviderManager.service.ts` owns the provider registry, configurable order, progressive fallback, official website candidate selection, provider telemetry and provider comparison.
- Default order is Exa → Brave → Serper → Tavily; a high-confidence website candidate stops further calls.
- Tavily client contains both search and extract operations and website-candidate scoring helpers. This is an overlap between discovery and extraction responsibilities.

### Other discovery/data connectors
- MCA: `dataGovMca.client.ts`, `companySync.queue.ts`, `companySync.worker.ts` (worker discovered in repository tree; implementation needs focused follow-up before refactoring).
- Local business: `osm.connector.ts`, optional `googlePlaces.client.ts`, ingestion worker.
- Education: `educationDirectory.connector.ts` with AISHE/UGC/AICTE/NIRF normalization; CSV mapping in `csvImport.connector.ts`.
- GST: `gstProvider.client.ts` is an authorized GSP adapter requiring configured credentials; it does not scrape GST portal pages.
- Generic connector contract: `connector.interface.ts`.
- Optional mock connector exists for development fixtures.

## 3. Existing extraction and enrichment

- `Backend/src/services/enrichment.service.ts` currently combines website discovery, direct HTTP fetching, contact-page selection, contact extraction, contact persistence and fallback enrichment.
- Direct HTTP fetch is implemented in this service (observed around line 550).
- Firecrawl: `integrations/firecrawl.client.ts`; used as a fallback after direct HTTP according to its comment and service call sites.
- Tavily Extract: `extractWithTavily` in `integrations/tavily.client.ts`; used as another extraction fallback.
- Hunter: `integrations/hunter.client.ts`; domain-search email lookup.
- Contact validation and extraction include email syntax/template filtering, Indian mobile/landline normalization, and extraction from mailto/tel/JSON-LD/HTML.
- `verification.service.ts` handles contact verification/scoring; `normalization.service.ts` and `geoNormalization.service.ts` normalize values.

## 4. Current queues and workers

Existing queue names in `Backend/src/queues/queueNames.ts`:
- `company-sync`
- `gst-business-sync`
- `local-business-discovery`
- `college-sync`
- `website-discovery`
- `contact-enrichment`
- `contact-verification`
- `deduplication-analytics`

Queue definitions are in `companySync.queue.ts`, `enrichmentQueues.ts`, `ingestionQueues.ts`, and `analyticsQueue.ts`. Workers are started together by `workers/index.ts`: company sync, multi-source ingestion, enrichment/verification and analytics maintenance. The enrichment dispatcher periodically selects eligible company/business/college records and enqueues website or contact work. Ingestion also automatically enqueues enrichment after successful added/updated records, capped by `maxAutoPerSync`.

**Important:** the current queues already cover much of the requested pipeline. Adding similarly named queues before verifying job semantics would risk duplicate processing.

## 5. Shared data and provenance

Existing canonical models:
- `Company`, `Business`, `College` with shared CRM and provenance fields.
- `Contact` with entity association, source URL/provider, discovered/checked/verified timestamps, confidence, verification status, branch reference and unique contact indexes.
- `Source` for source enablement, cadence, configuration status, sync health and request/quota metadata.
- `SourceRecord` for raw source payload snapshots tied to a canonical entity.
- `EnrichmentJob`, `SyncJob`, `AuditLog`, `LeadActivity`, `SuppressionEntry`, and related operational models.

Canonical records already preserve source IDs, source URL, license, attribution, confidence, observation timestamps and verification status. Existing deduplication/upsert logic is in `deduplication.service.ts`.

**Gap:** no dedicated search-candidate model was found in the inspected model inventory. Search results are currently normalized as provider results and selected website candidates; `SourceRecord` is a snapshot linked to an existing entity, not a generic unmerged discovery-candidate store. This is a key design decision for the approved implementation phase.

## 6. Provider budgets and health

- `providerBudget.service.ts` tracks provider health and usage, but the main automation budget/config shape is substantially Tavily-centric (daily/monthly credits, Tavily source lookup, Tavily Redis budget keys).
- Search provider manager separately records per-provider request/error/latency and credit counters in Redis.
- Firecrawl has provider availability checks and rate limiting.
- Worker website-discovery concurrency uses a Tavily-named RPM setting even though the worker performs the broader website discovery stage.

**Gap:** provider health exists, but independent engine-level enablement, concurrency, rate limits, retry policies and budget isolation are not consistently modeled as separate search-engine versus extraction-engine controls. A future refactor must preserve legacy settings during migration and must not let Tavily quota disable unrelated providers or the overall dispatcher.

## 7. Frontend and CRM

- Primary Intelligence Hub: `Frontend/src/components/admin/intelligence/IntelligenceHub.tsx`.
- API client: `Frontend/src/services/intelligenceApi.ts`.
- Backend routes/controller: `Backend/src/routes/intelligence.routes.ts`, `controllers/intelligence.controller.ts`.
- Existing hub displays company/business/college data, lead details, sources, jobs, analytics, queue and worker/automation status.
- Separate legacy organisation discovery UI exists at `Frontend/src/components/admin/organisations/DiscoverOrganisationsTab.tsx`. It uses a hard-coded sample feed and simulated timeout results, then writes into the frontend CRM context. It is not wired to the backend provider search flow.
- `OrganisationsPage.tsx` exposes this legacy Find New Leads tab alongside the Intelligence Hub. This conflicts with the desired single-hub experience and should be evaluated for consolidation after approval, not removed during the audit.

## 8. Main overlaps and architectural gaps

1. Website discovery is implemented inside `enrichment.service.ts` and depends on the shared search provider manager.
2. Tavily client combines search, extract and website scoring.
3. `enrichment.service.ts` mixes discovery, HTTP extraction, contact extraction and persistence.
4. Queue/worker startup is shared; logical stages are separate, but process-level engine independence is not established.
5. Automation settings and budget checks are tied to Tavily in important paths.
6. Generic search candidates are not clearly persisted separately from canonical organisations.
7. Professional platform source metadata exists for LinkedIn only as a disabled/manual-reference source; no authorized LinkedIn/Upwork/Fiverr/Clutch/Wellfound connector implementation was found in the integration inventory.
8. The legacy frontend discovery tab is simulated and duplicates the concept of discovery outside the desired unified Intelligence Hub.
9. Opportunity model/queue/API/view was not found in the inspected repository inventory.

## 9. Recommended target boundary (no implementation performed)

- **Search & Discovery internal module:** provider registry/adapters, query planning, discovery connectors, normalized candidate records, candidate dedupe, source evidence and search telemetry.
- **Extraction & Enrichment internal module:** URL intake (search candidate, canonical record, CSV/API), policy/robots checks, direct HTTP/Firecrawl/Tavily extraction adapters, contact normalization and verification.
- **Shared domain layer:** existing Company/Business/College/Contact/Source/SourceRecord models and CRM services remain canonical. Candidate-to-canonical promotion must be explicit and evidence-based.
- **Orchestration:** reuse current BullMQ queues and job IDs where equivalent; split configuration and health by engine/provider without duplicating workers or jobs.
- **UI:** preserve one Intelligence Hub as the operational/data interface; consolidate the legacy simulated discovery tab only after API parity and regression validation.

## 10. Audit limitations

This was a repository source inspection, not a live integration test. No credentials, provider account states, Redis state, MongoDB records, production queue contents, external API permissions, robots responses or marketplace terms were verified. Some large files were inspected by bounded excerpts and symbol search; any implementation plan must trace the complete call graph and relevant tests before editing.

## 11. Approval gate

Phase 1 audit only. No application code changed and no tests were run as part of this read-only review. Await explicit approval before Phase 2 design/implementation.
