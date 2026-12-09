# PHASE 13E — DEDUPLICATION & BRANCH VALIDATION REPORT

**Date:** 2026-12-04  
**Service:** `Backend/src/services/deduplication.service.ts`

| Scenario | Input | Matching Decision | Database Outcome | Result |
|---|---|---|---|---|
| **1. Exact duplicate** | `Pilot Cafe` (`pilot/branch-test-1`, Pune `411004`) submitted twice | Matched `(source, sourceRecordId)` + `payloadHash` | First: `added`, Second: `skipped`, `sameEntityId: true` | **PASS** |
| **2. Same business, different branches** | `Pilot Cafe` (`pilot/branch-test-2`, Viman Nagar `411014`, 9+ km away) | Different `sourceRecordId`, distance > 150m | Separate `Business` record (`action: "added"`, `separateEntityId: true`) | **PASS** |
| **4. Different names, same address/coords** | `Apex Dental Clinic` at same `(18.5204, 73.8415)` | Name mismatch (`normalizedName` differs) | Separate `Business` record (`action: "added"`, `separateEntityId: true`) | **PASS** |
| **5. Same college, multiple sources** | `IIT Bombay` (`nirf`, `city: "Mumbai"`) vs existing `U-0309` (`aishe`, `city: "Mumbai"`, `district: "Mumbai Suburban"`) | Matched `normalizedName + state + city` | Merged (`action: "updated"`, `sourceIds: ["aishe", "nirf"]`, `nirfRank: 3`) | **PASS** |
| **6. Parent organisation & branches** | `Pilot Cafe` Viman Nagar branch | Linked to FC Road record via `parentOrganisationId` | `parentOrganisationId` points to FC Road `_id` without merging | **PASS** |
