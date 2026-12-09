# PHASE 13D — EDUCATIONAL INSTITUTION DATA VALIDATION

**Date:** 2026-12-04  
**Connector:** `Backend/src/integrations/educationDirectory.connector.ts` (`normalizeEducationDirectoryRows`)

## 1. Pilot Dataset Breakdown

| Source | Input Records | Added | Updated (Merged) | License / Attribution |
|---|---:|---:|---:|---|
| `aishe` | 5 | 5 | 0 | Govt. of India Open Data / AISHE |
| `ugc` | 1 | 0 | 1 | Official UGC Public University Directory |
| `aicte` | 1 | 0 | 1 | Official AICTE Approved Institutions Directory |
| `nirf` | 1 | 0* | 1** | Official NIRF Published Rankings (Supplementary) |

\* Initial NIRF run created a separate record because NIRF supplied `City: "Mumbai"` without `District`, whereas AISHE had `District: "Mumbai Suburban"`.  
\** Fixed in `deduplication.service.ts` (`$or: [{ district: loc }, { city: loc }]`); re-verified in Phase 13E where `nirf` merged cleanly into IIT Bombay (`aisheCode: U-0309`, `nirfRank: 3`, `sourceIds: ["aishe", "nirf"]`).

## 2. Multi-Source Provenance & Distinction Verified

- **Savitribai Phule Pune University (`U-0323`)**: `sourceIds: ["aishe", "ugc"]`, `recognitionStatus: "Section 2(f) & 12(B)"`.
- **Veermata Jijabai Technological Institute (`C-33921`)**: `sourceIds: ["aishe", "aicte"]`, `aicteId: "1-4321901"`, `approvalStatus: "AICTE Approved"`.
- **Indian Institute of Technology Bombay (`U-0309`)**: `sourceIds: ["aishe", "nirf"]`, `nirfRank: 3`, `nirfCategory: "Engineering"`.
- Missing recognition/approval fields remain `undefined` (never treated as unrecognized).
