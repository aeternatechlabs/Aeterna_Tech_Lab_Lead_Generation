# PHASE 13A — READ-ONLY REPOSITORY AUDIT REPORT

**Date:** 2026-12-04  
**Scope:** Read-only inspection of Aeterna Tech Labs Business Intelligence & Lead Generation Platform (`Backend/` and `Frontend/`).  
**Rule Check:** Zero source code, `.env`, MongoDB, Redis, or BullMQ modifications were made during Phase 13A.

---

## 1. Existing Architecture

- **Frontend:** React + TypeScript + Vite (`Frontend/src`) with cookie-based admin authentication (`authMiddleware` + `adminMiddleware`), `IntelligenceHub.tsx`, `LeadDetailModal.tsx`, `OrganisationsPage.tsx`, `AdminDashboardPage.tsx`, and `intelligenceApi.ts`.
- **Backend:** Node.js + Express + TypeScript (`Backend/src`) with modular routes (`/api/auth`, `/api/crm`, `/api/intelligence`, `/api/sources`, `/api/jobs`, `/api/suppression`, `/api/admin`).
- **Database:** MongoDB (Mongoose) storing `Company`, `Business`, `College`, `Contact`, `Source`, `SourceRecord`, `SyncJob`, `EnrichmentJob`, `LeadActivity`, `SuppressionEntry`, `AuditLog`, `StateSyncStatus`, and `SystemLock`.
- **Queues & Workers:** Redis + BullMQ (`COMPANY_SYNC`, `COLLEGE_SYNC`, `GST_BUSINESS_SYNC`, `LOCAL_BUSINESS_DISCOVERY`, `WEBSITE_DISCOVERY`, `CONTACT_EXTRACTION`, `CONTACT_VERIFICATION`, `DEDUP_ANALYTICS`) with daily IST schedulers in `Backend/src/queues/scheduler.ts`.

---

## 2. Verified Implementation

| Audit Question | Status | Verified Evidence |
|---|---|---|
| Are all connectors registered? | **PASS** | `sources.constants.ts` + `sourceSeed.service.ts` register `mca_rocs`, `gst_sp`, `gst_portal`, `udyam`, `aishe`, `ugc`, `aicte`, `nirf`, `state_directory`, `osm_extract`, `google_places`, `csv_import`, `exa`, `brave`, `serper`, `tavily`, `firecrawl`, `filesure`, `indiacos`, and disabled `indiamart`, `justdial`, `linkedin`. |
| Are Business & College routed to correct models? | **PASS** | `Business` (`Backend/src/models/Business.ts`) and `College` (`Backend/src/models/College.ts`) are distinct Mongoose models; `deduplication.service.ts` routes `upsertBusinessRecord` -> `Business` and `upsertCollegeRecord` -> `College`. |
| Are source IDs, license & attribution persisted? | **PARTIAL** | `sharedFields.ts` defines `sourceIds[]`, `license`, `attribution`, `firstObservedAt`, `lastObservedAt`, `sourceConfidence`, and `deduplication.service.ts` populates them for `Business` and `College` (and `SourceRecord` snapshots). `osm.connector.ts` and `educationDirectory.connector.ts` supply ODbL / Govt attribution, though `csvImport.connector.ts` (`mapCsvRowToBusinessInput`) does not yet attach `license`/`attribution` automatically. |
| Are state, district, city & PIN normalized? | **PASS** | `geoNormalization.service.ts` normalizes all 28 Indian states + 8 UTs, common spelling aliases (`Orissa -> Odisha`, `Pondicherry -> Puducherry`, `Bangalore -> Bengaluru`), and 6-digit PINs (`^[1-9][0-9]{5}$`). |
| Are branch records handled safely? | **PASS (needs live verification)** | `upsertBusinessRecord` matches on `gstin`, `udyamNumber`, `(source, sourceRecordId)`, or `normalizedName + state + <=150m geo-proximity`. Same-name records in different cities/coordinates remain separate and link via `parentOrganisationId`. |
| Are API filters & pagination server-side? | **PASS (backend)** | `intelligence.controller.ts` (`listBusinesses`, `listColleges`) applies MongoDB filters (`q`, `state`, `district`, `city`, `category`, `source`, `minScore`, `hasWebsite`, `institutionType`, `affiliatedUniversity`, `academicYear`) with `.skip()` / `.limit(<=50)` server-side pagination. |
| Are authentication & permissions enforced? | **PASS** | `intelligence.routes.ts`, `sources.routes.ts`, `jobs.routes.ts`, and `suppression.routes.ts` all apply `router.use(authMiddleware, adminMiddleware)`. |
| Are Google Places & restricted scrapers disabled? | **PASS** | `google_places` requires both `GOOGLE_PLACES_APPROVED=true` and `GOOGLE_PLACES_API_KEY`; `indiamart`, `justdial`, `linkedin` are `permission_required` and `isEnabledByDefault: false`. |

---

## 3. Missing Functionality & Potential Defects Found

1. **Defect — `triggerSourceSync` queue routing (`Backend/src/controllers/sources.controller.ts` lines 165–189):**
   - `aishe` routes to `collegeSyncQueue`, `gst_sp`/`udyam` route to `gstBusinessSyncQueue`, and all other codes fall into `else` -> `localBusinessQueue`.
   - **Impact:** Triggering manual sync for `ugc`, `aicte`, or `nirf` would route to `localBusinessQueue` instead of `collegeSyncQueue`.
2. **Defect — `importCsvDataset` auto-enrichment gap (`Backend/src/controllers/sources.controller.ts` lines 238–275):**
   - `importCsvDataset` queues `enqueueEntityEnrichmentPipeline` for newly imported `company` records, but does not enqueue `business` or `college` records after CSV import (nor does it route `ugc`/`aicte`/`nirf`/`aishe` through `normalizeEducationDirectoryRows`).
3. **Defect — Coordinate range validation missing (`Business.ts`, `College.ts`, `deduplication.service.ts`):**
   - `latitude` and `longitude` are typed as `Number` without range validation (`-90..90`, `-180..180`) or `NaN` guards.
4. **Gap — Frontend UI does not expose all new Phase 10 filters/fields (`IntelligenceHub.tsx`, `LeadDetailModal.tsx`):**
   - `intelligenceApi.ts` DTOs were updated, and the backend supports `district`, `city`, `category`, `affiliatedUniversity`, `academicYear`, `source`, `minScore`, and `hasWebsite=false`, **but** `IntelligenceHub.tsx` and `LeadDetailModal.tsx` do not yet render those filter controls or display `latitude`/`longitude`/`license`/`attribution`/`aicteId`/`nirfRank`.
5. **Gap — Live data not yet ingested/validated in MongoDB:**
   - Fixture tests pass (`56` tests across `14` files historically reported), but live MongoDB collections (`businesses`, `colleges`, `sourcerecords`) have not yet been audited in Phase 13B or populated with a live OSM Pune pilot (Phase 13C) or official education CSV import (Phase 13D).

---

## 4. Risk Assessment

| Risk | Severity | Mitigation |
|---|---|---|
| Triggering `ugc`/`aicte`/`nirf` sync via API hits wrong queue | **Medium** | Update `sources.controller.ts` to route `aishe`, `ugc`, `aicte`, `nirf` to `collegeSyncQueue`. |
| Unbounded Overpass queries could trigger HTTP 429 from `overpass-api.de` | **Medium** | Keep `osm.connector.ts` strictly city/district-scoped (`limit <= 100`, `rl:osm:overpass <= 10/min`) and prefer regional extracts for larger runs. |
| Invalid `lat`/`lon` from external extracts stored as `NaN` or out-of-range | **Low** | Add finite-number & coordinate range checks (`[-90, 90]`, `[-180, 180]`) in `osm.connector.ts` / `deduplication.service.ts`. |
| UI filters lag behind backend query capabilities | **Low** | Expose `district`, `city`, `category`, `affiliatedUniversity`, `academicYear`, `hasWebsite`, and provenance fields in `IntelligenceHub.tsx` & `LeadDetailModal.tsx` after validation. |

---

## 5. Recommended Next Steps (Subject to Approval)

1. **Approve Phase 13B (Database Validation):** Inspect live MongoDB collections (`Business`, `College`, `Contact`, `Source`, `SourceRecord`, `SyncJob`, `EnrichmentJob`, `LeadActivity`, `AuditLog`) and produce `PHASE_13_DATABASE_VALIDATION.md`.
2. **Fix verified Phase 13A defects** (`sources.controller.ts` education queue routing + coordinate validation) once approved, then execute **Phase 13C (Pune OSM Live Pilot, <= 100 elements / <= 50 unique businesses)** and **Phase 13D (Official Education CSV Pilot, <= 100 records)**.

---

**STOPPING HERE (PHASE 13A COMPLETE).**  
Awaiting your explicit approval to proceed to **Phase 13B — Database Validation**.
