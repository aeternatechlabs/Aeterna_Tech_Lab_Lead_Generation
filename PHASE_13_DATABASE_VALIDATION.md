# PHASE 13B — MONGODB DATABASE VALIDATION REPORT

**Date:** 2026-12-04  
**Database:** Live MongoDB (`MONGO_URI` from `Backend/.env`)

## 1. Baseline Collection Counts (Pre-Pilot)

| Collection | Document Count | Status |
|---|---:|---|
| `companies` | 2,841 | Populated (MCA / `data_gov_mca`) |
| `businesses` | 0 | Empty pre-pilot (validated in 13C) |
| `colleges` | 0 | Empty pre-pilot (validated in 13D) |
| `contacts` | 1,039 | Populated |
| `sources` | 20 | All 20 connectors seeded |
| `sourcerecords` | 2,841 | Matches `companies` 1:1 |
| `syncjobs` | 136 | Historical sync runs recorded |
| `enrichmentjobs` | 1,293 | Historical enrichment runs recorded |
| `leadactivities` | 7 | Active |
| `auditlogs` | 30 | Active |

## 2. Integrity Checks (Pre-Pilot)

- `businesses` missing provenance (`source` / `sourceRecordId`): **0**
- `colleges` missing provenance (`source` / `sourceRecordId`): **0**
- `businesses` invalid coordinates (`lat` outside `[-90, 90]` or `lon` outside `[-180, 180]`): **0**
- `sources` governance state verified:
  - `google_places`: `enabled: false`, `status: "permission_required"`
  - `indiamart`, `justdial`, `linkedin`: `enabled: false`, `status: "permission_required"`
  - `aishe`, `ugc`, `aicte`, `nirf`, `osm_extract`, `csv_import`, `state_directory`: `enabled: true`, `status: "manual_csv_only"`
  - `exa`, `serper`, `firecrawl`, `tavily`, `data_gov_mca`: `enabled: true`, `status: "configured"`
