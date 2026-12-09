# Unified Intelligence Hub Architecture Audit

**Project:** Aeterna Tech Labs  
**Audit phase:** Phase 1 — read-only  
**Product constraint:** One primary user-facing Intelligence Hub; Search & Discovery and Extraction & Enrichment remain internal backend capabilities.

## 1. Existing user-facing structure

### Primary Intelligence Hub
- `Frontend/src/components/admin/intelligence/IntelligenceHub.tsx` is the primary operational interface.
- It has company, business and college data slices; filters; lead detail; CSV import; source administration; sync jobs; analytics; suppression; worker health and automation status.
- API integration is centralized in `Frontend/src/services/intelligenceApi.ts`.
- Backend endpoints are protected by authentication and admin middleware in `Backend/src/routes/intelligence.routes.ts`.
- The backend controller reads/writes existing Company, Business, College, Contact, SourceRecord and CRM activity data.

### Additional organisation UI
- `Frontend/src/pages/admin/OrganisationsPage.tsx` has tabs for All Leads, Find New Leads and Reports.
- Find New Leads renders `DiscoverOrganisationsTab.tsx`, which contains a sample hard-coded feed and simulated discovery (timeout-generated data), rather than a live backend search API.
- Reports uses the Intelligence Hub in reports mode.
- The saved CRM organisation view uses a separate frontend context. This is a legacy surface that must be reconciled carefully, not deleted blindly.

## 2. Current data coverage

Existing canonical types:
- Company: legal name, CIN/LLPIN/GSTIN, incorporation/status, industrial classification and location.
- Business: category, GSTIN/Udyam, MSME category, address, geo coordinates and location.
- College: AISHE/AICTE/UGC/NIRF identifiers/status, affiliation and location.
- Contact: business/institutional email, phone, department, source URL/provider, confidence and verification status.

Existing supporting records:
- Source and SourceRecord preserve connector metadata, raw payload and provenance.
- LeadActivity and CRM fields support lifecycle and audit trail.
- SuppressionEntry supports do-not-contact/suppression handling.

**Not found in inspected model inventory:** a dedicated Opportunity model and associated opportunity routes, queue, API client or Intelligence Hub view. Agencies/service providers may fit the existing business/company categories, but a dedicated agency type or view was not confirmed.

## 3. Automatic workflow already present

1. Source ingestion workers normalize and upsert companies/businesses/colleges.
2. Added/updated records are passed to `enqueueEntityEnrichmentPipeline` up to a configured per-sync cap.
3. The dispatcher independently scans eligible canonical entities, respects eligibility/cooldown/leases and enqueues website discovery or contact extraction.
4. Website worker calls website discovery.
5. When a website is found, it chains contact enrichment.
6. Contact worker extracts and persists contacts, then queues verification/scoring.
7. Analytics and worker health are surfaced through the admin monitoring endpoints.

The core automated discovery-to-enrichment path therefore exists for ingested canonical organisation records.

## 4. Gaps against the one-hub product requirement

- Search results do not appear to have a dedicated candidate lifecycle/store before canonical promotion.
- Manual CSV upload exists, but its complete upload-to-enrichment behavior should be regression-traced before refactoring.
- Professional platform opportunity discovery is not implemented in the inspected source inventory.
- The legacy Find New Leads tab simulates results and should not be mistaken for production discovery.
- Hub summary metrics are organization/contact/enrichment focused; opportunity and agency counts/views are not present in the inspected analytics/model inventory.
- Operational monitoring is present but currently shares provider/automation structures with Tavily-oriented enrichment settings.
- One UI still contains source administration and operational controls within the Intelligence Hub. The intended final UX should keep these in existing admin/monitoring areas rather than introduce separate engine dashboards.

## 5. Suggested unified interface model (for approval, not implemented)

Keep the existing Intelligence Hub as the single primary place for:
- Companies & businesses.
- Colleges & universities.
- Contacts.
- Opportunities only after a compliant opportunity source and model are approved.
- Agencies/service providers through existing organisation records where sufficient classification exists.

Keep search and extraction provider configuration, job state, worker health, budgets and failures as admin-only operational status within existing monitoring areas. Do not create separate Search Engine or Extraction Engine navigation pages.

## 6. Required regression protections

Before implementation, map and test:
- Authentication/authorization on all existing intelligence and CRM endpoints.
- Company, business and college list/detail/update flows.
- Contact association, branch identity, suppression and verification.
- CSV import for each supported entity type.
- MCA sync and GST verification.
- OSM and approved Google Places ingestion.
- Education dataset imports.
- Existing deduplication, source evidence and activity history.
- Queue idempotency and automatic dispatch.
- Legacy saved CRM organisations and any conversion/migration expectations.

## 7. Audit limitations

No live browser UI, MongoDB records, Redis queues, production credentials or provider permissions were inspected. Findings describe repository code only. No code was changed and no tests were run.

## 8. Approval gate

This document completes the read-only unified Intelligence Hub audit. Wait for explicit approval before changing UI, routes, models, services or queues.
