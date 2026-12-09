# Aeterna Tech Labs — Nationwide India Coverage Audit

**Audit date:** 5 December 2026  
**Scope:** Technical regional support, source availability, persisted coverage, ingestion progress and mapping quality.

## Executive conclusion

**Nationwide technical support: PARTIAL. Nationwide verified coverage: FAIL.** The code has state filters, regional normalization, resumable MCA offsets and regional OSM extract ingestion. The live database does not contain a nationwide business or education dataset, and MCA state sync metadata indicates shallow partial ingestion only. The presence of 37 regional config/status rows is not evidence of a complete national import.

## Indian state and Union Territory configuration

The current official national structure is 28 states and 8 Union Territories. The Ministry of Home Affairs Union Territories page identifies eight UTs and lists **Dadra and Nagar Haveli & Daman and Diu** as one combined Union Territory. See <https://www.mha.gov.in/index.php/union-territories-divisions> (reviewed 5 Dec 2026).

`Backend/src/constants/sources.constants.ts` has a comment saying “28 Indian States + 8 Union Territories (36 total)” but the actual `INDIA_STATE_CONFIGS` array contains **37 entries**: 28 states plus 9 UT-style codes because Dadra & Nagar Haveli (`DN`) and Daman & Diu (`DD`) are still separate entries. `geoNormalization.service.ts` has normalization logic that can map the former names to the combined territory; the API state list and historical state-sync rows have not been consolidated into one canonical UT partition.

**Status: FAIL.** The count comment is wrong and the state API filters/rows retain an obsolete split. A migration/alias plan is needed before consolidating historical values.

## Actual stored region coverage

| Entity type | Records | Distinct stored state labels | Coverage interpretation |
|---|---:|---:|---|
| Companies | 2,841 | 37 | Data.gov MCA company snapshot; state labels include the old DN/DD split |
| Businesses | 227 | 15 | Small OSM-derived subset; not nationwide coverage |
| Colleges | 84 | 13 | Mostly OSM-origin, with a handful of AISHE/NIRF imports |

The number of state labels does not mean complete coverage in each region. The business and college counts are especially sparse.

## MCA source availability versus imports

Read-only `StateSyncStatus` aggregation:

| Metric | Value |
|---|---:|
| State/UT sync rows | 37 |
| Rows marked `completed` | 37 |
| Sum of `totalAvailable` across rows | 3,738,721 |
| Sum of `recordsImported` across rows | 2,641 |
| Sum of `lastOffset` across rows | 2,841 |

The ratio 2,641 / 3,738,721 is approximately **0.071%** of the summed reported available count. This is an indicator of shallow progress, not a reliable estimate of unique national coverage if dataset partitions overlap or source counters are inconsistent.

Specific counterexamples:

- Gujarat is marked `completed` while its `recordsImported` counter is 0 against 227,603 reported available.
- Many regions have only 50 or 100 imported, despite large `totalAvailable` counts.
- Several rows marked `completed` retain rate-limit errors such as “31/30 rpm” through “46/30 rpm” or historical `fetch failed` errors.
- `data_gov_mca` Source reports 2,791 imported; Company collection contains 2,841; state imported counters sum to 2,641. These measures must be reconciled before any coverage percentage is published.

The scheduled MCA job is configured for ALL_INDIA with limit 50 and maxPages 1 per daily schedule. Manual fan-out supports state-scoped jobs, but the current schedule itself does not show a full state-by-state exhaustive crawl. The source definition describes this as a monthly snapshot rather than a live daily registration feed.

## Local business coverage

OSM uses category mapping, element IDs, coordinate validation, address normalization, `ODbL-1.0` and contributor attribution. The source definition and worker explicitly avoid unrestricted national Overpass polling; ingestion is through permitted regional extracts or bounded city/district scopes. The database has 227 Business records across 15 states, 224 addresses, 206 PIN codes and coordinates for all 227.

This is a functioning regional connector and a small existing dataset, **not** a populated all-India local-business directory. Google Places is disabled and storage-restricted. No IndiaMART/Justdial feed is enabled; both require permission.

## College/university coverage

The education row normalizer keeps AISHE, UGC, AICTE and NIRF attributes separate. The current 84 records are from `osm_extract` 78, `aishe` 5 and `nirf` 1. Only 13 distinct states are represented. The AISHE/UGC/AICTE/NIRF sources are configured as manual CSV/official published data workflows rather than open daily live APIs. Recent AISHE queue jobs failed with the explicit no-open-daily-bulk-API error.

No evidence supports complete nationwide university, engineering, medical, pharmacy or all institution-type coverage. UGC recognition, AICTE approval, AISHE listing and NIRF ranking are correctly represented as different fields, but the live sample is too small to establish full reconciliation.

## Geographic and normalization controls

| Capability | Status | Evidence / gap |
|---|---|---|
| State aliases | PARTIAL | Normalizer maps aliases; legacy UT partition remains in config/history |
| District/city normalization | PARTIAL | Helpers and fields exist; coverage uneven by entity/source |
| PIN validation | PARTIAL | Format normalizer exists; no nationwide PIN reference dataset checked |
| Latitude/longitude validation | PASS | OSM parser enforces numeric latitude/longitude bounds |
| City/district-scoped OSM ingestion | PARTIAL | Targeted regional workflow only; no complete all-India ingest |
| Regional extract support | PARTIAL | Parser stamps ODbL license and attribution; only small set of records currently stored |
| Cross-state dedup | PARTIAL | Company/Business/College authoritative IDs and normalized names; no proof of a complete cross-state data reconciliation pass |
| Resumable MCA sync | PARTIAL | Offsets persisted per state; completion and totals show unresolved partial progress |
| Nationwide reporting | PARTIAL | State coverage endpoint exists; labels and counts overstate completion if status alone is used |

## Coverage conclusion by level

| Level | Status | Explanation |
|---|---|---|
| Nationwide architecture support | PARTIAL | State array, regional normalizers, per-state MCA filters and regional extract imports exist; UT count/config needs correction |
| Nationwide source availability | PARTIAL | MCA master dataset is configured; other government/local sources are manual/periodic or blocked |
| Nationwide data ingestion | FAIL | Small import counters vs source-reported availability; business and college data are sparse |
| Nationwide verified data coverage | FAIL | No audited completeness evidence, source freshness reconciliation or state-level data quality acceptance |

## Required next work

1. Correct the 28+8 state/UT canonical registry and map legacy DN/DD rows safely.
2. Reconcile `Source.totalRecordsImported`, Company collection, SourceRecord and StateSyncStatus counters.
3. Implement per-state paged progress with rate limits, continuation and a truthful `partial/completed/no_data` definition.
4. Publish source-specific regional counts and freshness rather than a single “nationwide” badge.
5. Import permitted official AISHE/UGC/AICTE/NIRF datasets and validate year/recognition/approval fields independently.
6. Use permitted regional OSM extracts and maintain required attribution/license evidence.
7. Do not claim national contact coverage from MCA company records; MCA does not supply contacts in the current mapper.

No regional or national ingestion was run during this audit.