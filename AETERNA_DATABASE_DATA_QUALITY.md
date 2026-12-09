# Aeterna Tech Labs — Database and Data Quality Audit

**Audit date:** 5 December 2026  
**Database:** MongoDB database name `aterna_tech_lab`  
**Mode:** Read-only counts, projections, aggregations, index listing and referential checks. No records were changed.

## Collection counts

| Collection | Documents |
|---|---:|
| `companies` | 2,841 |
| `businesses` | 227 |
| `colleges` | 84 |
| `contacts` | 3,346 |
| `sources` | 22 |
| `sourcerecords` | 3,158 |
| `syncjobs` | 139 |
| `enrichmentjobs` | 5,114 |
| `leadactivities` | 7 |
| `suppressionentries` | 0 |
| `auditlogs` | 42 |
| `discoverycandidates` | 5 |
| `projectopportunities` | 0 |
| `opportunitysettings` | 0 |
| `opportunityconnectors` | 0 |

These are actual counts at the time of the snapshot, not imported-row totals or unique real-world organisation totals.

## Entity completeness

### Companies — 2,841 records

| Field | Populated |
|---|---:|
| CIN | 2,108 |
| LLPIN | 0 |
| GSTIN | 0 |
| Registered address | 2,841 |
| State | 2,841 |
| City | 0 |
| PIN code | 0 |
| Website | 1,507 |
| Source/sourceRecordId/discoveredAt | 2,841 each |

The records are sourced from `data_gov_mca` in the source-record snapshot. The MCA mapper supports company name, CIN, company class/category/subcategory, ROC, authorized/paid-up capital, registration date, status, NIC classification, registered address and state. It does not map email, phone or website from MCA. The company record population therefore must not be described as an MCA contact directory.

The company source document reports `totalRecordsImported=2,791`, while the Company collection and data_gov_mca SourceRecord count are 2,841. StateSyncStatus counters sum to 2,641 imported. These three values do not reconcile and need a documented definition (initial import count, incremental import count, or current-state record count).

### Businesses — 227 records

| Field | Populated |
|---|---:|
| Address | 224 |
| State | 227 |
| District | 224 |
| City | 227 |
| PIN code | 206 |
| Latitude/longitude | 227 each |
| Website | 227 |
| GSTIN | 0 |
| Udyam number | 0 |
| License | 224 |
| Source/sourceRecordId | 227 each |

All observed business records are OSM-origin. Only 15 distinct states are represented. 14 records have `parentOrganisationId`; this is not a count of verified multi-branch organisations.

### Colleges — 84 records

| Field | Populated |
|---|---:|
| State | 84 |
| District | 82 |
| Address | 78 |
| Website | 82 |
| AISHE code | 5 |
| AICTE ID | 1 |
| UGC reference | 1 |
| Approval status | 1 |
| Recognition status | 1 |
| Academic year | 6 |
| NIRF rank | 2 |
| License | 84 |

Source distribution: 78 `osm_extract`, 5 `aishe`, 1 `nirf`. The source normalizer correctly has distinct attributes for AISHE identifiers, UGC recognition/reference, AICTE approval and NIRF ranking; the small live sample does not establish a reconciled national authoritative directory. Only 13 distinct states appear in stored college records.

## Contacts and verification quality

| Metric | Documents |
|---|---:|
| Total contacts | 3,346 |
| Email populated | 1,477 |
| Phone populated | 1,869 |
| Status `verified` with email | 1,401 |
| Status `unverified` with email | 3 |
| Status `unverified` phone-only | 1,869 |
| Status `invalid` | 73 |
| Source URL populated | 3,346 |
| Verification method populated | 3,346 |

Contact status counts: 1,401 verified, 1,872 unverified and 73 invalid. Contact source distribution includes `official_website` 2,898, `firecrawl` 278, `tavily_extract` 155 and `public_listing_snippet` 15. These are source labels, not a judgement of each source's permission or data quality.

`verification.service.ts` uses DNS MX lookup for email domains. An MX result establishes that the domain has mail-exchange records; it does **not** confirm that the specific mailbox exists, accepts mail or belongs to the named organisation. Phone-only contacts are intentionally left `unverified` and can receive `phone_format_valid`; a valid Indian format is not proof of ownership. No phone-only contact was marked verified in the inspected snapshot.

## Provenance, references and duplicates

| Check | Result |
|---|---:|
| Contact references without matching Company/Business/College | 0 |
| SourceRecord references without matching entity | 0 |
| Duplicate Company CIN groups | 0 |
| Duplicate Company LLPIN groups | 0 |
| Duplicate Business GSTIN groups | 0 |
| Duplicate Business Udyam groups | 0 |
| Duplicate College AISHE groups | 0 |
| Business parent organisation links | 14 |
| College parent organisation links | 1 |
| Company duplicate-candidate links | 1 |
| Business duplicate-candidate links | 0 |
| College duplicate-candidate links | 0 |

The deduplication service uses authoritative identifiers first and keeps name-based company matches as review candidates. Business matching includes same normalized name/state and a 150m proximity rule; college matching can match same normalized name/state/city-or-district when authoritative IDs are missing. Those soft rules need fixture-based branch/campus tests to ensure separate locations do not collapse.

Contacts have unique partial indexes on `(email, entityType, entityId)` and `(phone, entityType, entityId)`. These prevent repeated same contact values for the same entity, not cross-entity duplicates (which can be legitimate shared group/branch contacts). Business and college source ID arrays support source merging; Company data uses SourceRecord snapshots.

## Job and source provenance indicators

- SyncJobs: 139 total. Latest successful MCA jobs each processed 50 rows; AISHE recent jobs failed because the daily bulk API is not available.
- EnrichmentJobs: 5,114 total; status split included 4,187 completed, 895 failed and 32 running.
- `sources` has 22 records. The `data_gov_mca` source reports 2,791 imported, `lastSyncStatus=completed` and a stale `lastError=fetch failed` despite zero consecutive failures.
- `tavily` Source row was disabled, `configurationStatus=configured` because the key is present, and its `consecutiveFailures` value was 1,703.
- SuppressionEntries is empty (0 records), although suppression code and routes exist.
- AuditLogs has 42 and LeadActivities has 7 records.

## Data quality concerns

1. MCA collection/source/sync imported counts differ (2,841 vs 2,791 vs 2,641).
2. Company city and PIN fields are absent from the entire sample.
3. Only 2,108/2,841 company records have CIN; no LLPIN/GSTIN fields are populated.
4. Businesses have no GSTIN or Udyam values despite being described as MSME-capable.
5. Education population is small and source coverage fragmented; accreditation fields are sparsely populated.
6. 163 entity enrichment leases are expired; 32 EnrichmentJobs are still marked running.
7. License/provenance coverage differs by entity type; Company records show no license field and 3 Business records lack one.
8. The state coverage status `completed` is not equivalent to the entire source partition being exhausted.

## Database checks not performed

No full collection export, record-level content review, schema migration, `validate` collection command, duplicate merge, data repair, index build/rebuild or production record mutation was performed. Zero duplicate groups for selected identifiers does not prove the absence of fuzzy/name/address duplicates.