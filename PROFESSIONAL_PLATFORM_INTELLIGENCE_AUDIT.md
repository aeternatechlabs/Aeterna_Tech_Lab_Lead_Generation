# Professional Platform Intelligence Audit

**Project:** Aeterna Tech Labs  
**Audit phase:** Phase 1 — read-only repository audit  
**Scope:** LinkedIn, Upwork, Fiverr, Clutch, Wellfound and adjacent authorized-source integration readiness.

## 1. Executive summary

The inspected repository does not contain implemented API clients or connector workflows for LinkedIn, Upwork, Fiverr, Clutch or Wellfound. There is a source registry entry for LinkedIn, explicitly disabled and described as a public profile URL reference only; automated scraping/login is disabled. No dedicated opportunity model, opportunity queue or opportunity API/view was found in the inspected model/route/frontend inventory.

The codebase has reusable connector interfaces, source metadata, ingestion workers, BullMQ infrastructure, provenance records and a unified Intelligence Hub. These are useful foundations, but they do not constitute platform API authorization or implemented professional-platform integrations.

## 2. Platform-by-platform repository findings

| Platform | Repository evidence | Audit status |
|---|---|---|
| LinkedIn | Source metadata `linkedin` in `constants/sources.constants.ts`, disabled; manual reference only; note explicitly disallows automated scraping/login | No API client/authorized connector found |
| Upwork | No matching integration client, connector, route, model or queue found | Not implemented |
| Fiverr | No matching integration client, connector, route, model or queue found | Not implemented |
| Clutch | No matching integration client, connector, route, model or queue found | Not implemented |
| Wellfound | No matching integration client, connector, route, model or queue found | Not implemented |

A domain appearing in a search exclusion/aggregator list is not an integration. The presence of a source name or URL in metadata does not prove API access.

## 3. Existing reusable foundations

- `Backend/src/integrations/connector.interface.ts`: generic connector and normalized-record contracts.
- `Backend/src/constants/sources.constants.ts`: source registry metadata, enablement defaults, cadence and rate limits.
- `Backend/src/models/Source.ts`: source enablement, configuration status, sync health and rate-limit metadata.
- `Backend/src/models/SourceRecord.ts`: raw source snapshots associated with canonical entities.
- `Backend/src/queues/ingestionQueues.ts`, `companySync.queue.ts`, `enrichmentQueues.ts`: existing BullMQ queues.
- `Backend/src/workers/ingestion.worker.ts`: source sync/upsert and automatic enrichment dispatch.
- `Backend/src/services/deduplication.service.ts`: canonical organization upsert and source provenance.
- `Backend/src/models/Company.ts`, `Business.ts`, `College.ts`, `Contact.ts`: current shared record types.

## 4. Opportunity intelligence gap

No dedicated Opportunity schema/model was found in the inspected `Backend/src/models` inventory. No opportunity-specific backend route, queue, ingestion connector or Intelligence Hub opportunity view was found. The CRM frontend has an organisation opportunity concept in its client-side CRM context, but this is not evidence of a persisted, platform-fed backend opportunity pipeline.

Before implementing opportunity discovery, define:
- permitted platform/source and exact API product/endpoint;
- account/app approval and scopes;
- data retention and commercial-use restrictions;
- allowed fields and refresh/delete requirements;
- stable source opportunity ID and original URL;
- publication/expiry/status semantics;
- deduplication key and association confidence to an organisation;
- whether summaries, budgets and skill fields may be stored;
- suppression/opt-out and platform-specific deletion handling.

Opportunity records should remain separate from organisation contact records and should not trigger automated outreach.

## 5. Feasibility and permission verification required before implementation

For each platform, verify from its current official developer documentation, account dashboard and applicable agreements:
1. API/product availability and registration process.
2. Approval, partner status, OAuth scopes and endpoint access.
3. Explicitly permitted discovery/search use cases.
4. Whether external storage and commercial lead intelligence are allowed.
5. Field-level restrictions, retention, refresh and deletion requirements.
6. Rate limits, quotas and pricing.
7. Attribution requirements and restrictions on derived data.
8. Whether jobs/opportunities may be stored and displayed outside the platform.

Do not implement based on public webpage visibility, guessed endpoints, browser automation or unofficial scraping. In particular, do not scrape LinkedIn member profiles or harvest personal contact data; do not scrape Upwork/Fiverr accounts or bypass marketplace communication/access controls. Keep connectors disabled until written permission and credentials are confirmed.

## 6. Non-platform public sources already present

The repository has existing integrations or import paths for:
- data.gov.in MCA company master data;
- authorized GST GSP verification adapter;
- OSM regional extract/local-business connector;
- optional Google Places API gated by explicit approval and credentials;
- AISHE/UGC/AICTE/NIRF directory normalization/imports;
- permitted CSV imports;
- Exa, Brave, Serper and Tavily search;
- direct HTTP, Firecrawl, Tavily Extract and Hunter domain lookup for enrichment.

Each source still requires its own license, terms, permission and account configuration checks before production use.

## 7. Recommendation

Treat professional-platform connectors as a separate future workstream after the two-engine boundaries and shared candidate/canonical data lifecycle are approved. First build an integration feasibility matrix based on official current terms and actual developer-account access. Only then add connector adapters for approved endpoints, reusing the existing connector/source/queue patterns.

## 8. Audit limitations

This is a repository audit, not legal advice or an external terms-of-service review. No developer accounts, API credentials, approval emails, partner agreements or live endpoints were inspected. No external API calls were made. No code was changed and no tests were run.

## 9. Approval gate

Phase 1 only. Do not enable or implement any professional platform connector until feasibility, permission and data-use approval are documented.
