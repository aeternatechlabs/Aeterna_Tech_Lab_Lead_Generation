# Aeterna Tech Labs — Prioritized Missing-Feature Roadmap

**Audit date:** 5 December 2026  
**Purpose:** Recommendations only. This roadmap was not implemented during the audit.

## P0 — Critical operational and security failures

### P0.1 Separate global automation from individual provider status

- **Finding:** Tavily quota exhaustion writes `Source.isEnabled=false`; `getAutomationConfig()` then derives global `automationEnabled` from Tavily's source flag. The recovery helper is not called.
- **Business value:** Restores predictable operation and prevents one provider outage from suspending unrelated website/contact enrichment.
- **Technical dependencies:** Separate global administrator pause state from provider runtime health, source bulk-sync enablement and credentials; explicit state transitions and audit history.
- **Complexity:** Medium.
- **Cost:** Low direct cost; test work and no new provider spend.
- **Compliance:** Provider quota pause must remain isolated; no automatic paid retry loop.
- **Priority:** P0.

### P0.2 Apply one safe enqueue/pause/budget gate to every automatic path

- **Finding:** Scheduled analytics sweeps, company/ingestion workers and CSV import can enqueue without the same global pause check. Admin manual tick explicitly bypasses the guard.
- **Business value:** A global pause must actually pause all automatic work and protect budget caps.
- **Technical dependencies:** Shared enqueue policy/service, explicit manual override semantics, audit log and queue-level tests.
- **Complexity:** Medium–High.
- **Cost:** Low–Medium; prevents uncontrolled provider costs.
- **Compliance:** Respect global stop, source permission and provider quota before every external side effect.
- **Priority:** P0.

### P0.3 Reconcile expired enrichment leases and orphan running jobs

- **Finding:** 163 entity leases have expired and 32 EnrichmentJob documents remain `running`; website/contact queues had no active/waiting jobs at snapshot.
- **Business value:** Prevent records from being silently stuck, duplicated or repeatedly charged.
- **Technical dependencies:** Correlation ID/job ID mapping, generation/lease checks, idempotent state machine, dry-run report and admin-approved recovery.
- **Complexity:** Medium–High.
- **Cost:** No direct provider spend for reconciliation; retry cost must be budgeted.
- **Compliance:** Recovery must not rewrite or delete data without history; suppressed records must stay suppressed.
- **Priority:** P0.

### P0.4 Migrate stale/misplaced repeat-job schedulers safely

- **Finding:** Legacy repeat jobs remain in `gst-business-sync`, `local-business-discovery` and `college-sync` under scheduler IDs reused by the new analytics queue.
- **Business value:** Prevent old AISHE/GST/OSM jobs from continuing to fail or enqueue unsupported work.
- **Technical dependencies:** Enumerate expected scheduler keys; migration plan to remove only known stale IDs; dry-run and audit logging.
- **Complexity:** Low–Medium.
- **Cost:** Low.
- **Compliance:** Do not trigger nationwide OSM/GST or unauthorized education feeds during cleanup.
- **Priority:** P0.

### P0.5 SSRF-safe website fetching and proper robots handling

- **Finding:** Website `fetch()` does not show a private-IP/DNS/redirect allowlist. Robots parsing is narrow and missing/failed robots fetch returns allowed.
- **Business value:** Protects infrastructure, credentials and internal services while enabling safer public website extraction.
- **Technical dependencies:** DNS/IP checks at connection time, redirect hop validation, restricted ports/schemes, standards-aware robots parser, safe request proxy and tests.
- **Complexity:** High.
- **Cost:** Low–Medium engineering cost; may reduce crawl coverage when sites are blocked.
- **Compliance:** Respect robots directives, site terms, source rights and retention rules; robots permission alone is not a legal data license.
- **Priority:** P0 before enabling more extraction volume.

## P1 — Core intelligence quality and automation

### P1.1 Provider-independent budgets, quota and telemetry

- **Business value:** Know actual cost and failure rates; avoid false usage reports and global outages.
- **Dependencies:** Provider adapters, reservation/settlement model, price tables, daily/monthly cap, per-provider failure isolation, billing reconciliation.
- **Complexity:** High.
- **Cost:** Moderate build effort; provider usage may add subscription/credit costs.
- **Compliance:** Do not exceed plan limits or use unauthorized data; store usage evidence without API secrets.

### P1.2 Reconcile MCA state sync and complete bounded regional ingestion

- **Business value:** Meaningful company coverage and fresh records by region.
- **Dependencies:** Counter definitions, page/cursor recovery, rate-limit coordination, per-state completeness criteria, incremental update logic and source freshness UI.
- **Complexity:** High.
- **Cost:** Data.gov quota/network/worker infrastructure.
- **Compliance:** Preserve OGD attribution/license and avoid overstating source cadence or completeness.

### P1.3 Repair geographic taxonomy and business/education source coverage

- **Business value:** Correct nationwide reports and filters across all states and UTs.
- **Dependencies:** 28+8 canonical state registry, safe legacy alias migration, regional OSM extracts, approved official college CSVs and data-year management.
- **Complexity:** Medium–High.
- **Cost:** Dataset preparation/import and storage.
- **Compliance:** Per-file dataset terms, attribution and update cadence.

### P1.4 Contact quality and verification model

- **Business value:** Sales teams can distinguish discovered, syntax-valid, MX-domain-valid, phone-format-valid and independently verified contacts.
- **Dependencies:** Contact status state machine, evidence display, branch ownership, provider-verified phone option only if an approved service is selected.
- **Complexity:** Medium.
- **Cost:** Optional provider verification may be paid.
- **Compliance:** Minimize personal data, enforce suppression, define retention and permitted outreach basis.

### P1.5 Replace synthetic lead discovery UI and complete Intelligence Hub integration

- **Business value:** Admins only see genuine, source-backed discovery results and can manage contacts/opportunities in one place.
- **Dependencies:** Use real candidate APIs, label synthetic test fixtures visibly, add contact/opportunity views and operational status/empty/error states.
- **Complexity:** Medium.
- **Cost:** Low–Medium.
- **Compliance:** Keep original URL, source date, permission status and evidence with each result.

### P1.6 Expand regression and end-to-end test coverage

- **Business value:** Prevent unit-test-green but runtime-broken workflows.
- **Dependencies:** Disposable MongoDB/Redis test environment, fake providers, frontend browser tests, scheduler/worker tests and security test suite.
- **Complexity:** Medium–High.
- **Cost:** CI infrastructure and engineering time.
- **Compliance:** Test data only; never exercise live paid providers in ordinary CI.

## P2 — New authorized integrations

### P2.1 Upwork API (commercial use currently constrained)

- **Business value:** Potentially discover/manage projects available under an approved Upwork API use case.
- **Dependencies:** Account eligibility, developer app/key, required OAuth scopes, provider review, legal/commercial-use approval and strict API Terms interpretation.
- **Complexity:** High.
- **Cost:** Account eligibility and API engineering; Upwork's support guidance says API access is for personal/internal use and commercial use is not supported under the applicable guidance. Do not assume it can be used as a commercial third-party opportunity feed.
- **Compliance:** Obtain written clarification or a suitable API/MCP agreement before using any Upwork data in Aeterna's commercial CRM.

### P2.2 LinkedIn approved API products

- **Business value:** Limited authorized company/member/talent/marketing integration depending on product approvals.
- **Dependencies:** LinkedIn Developer App, company-page association, product-specific approvals (e.g., Sales Navigator/Talent/Marketing), OAuth flow and retention policy.
- **Complexity:** High.
- **Cost:** Partnership/application effort; API product conditions.
- **Compliance:** No unrestricted scraping, bulk member email extraction or assumption of unrestricted job/profile data.

### P2.3 Fiverr official MCP, narrowly scoped

- **Business value:** Seller/freelancer discovery and comparison for Aeterna's own vendor/talent sourcing.
- **Dependencies:** Official Fiverr MCP endpoint integration and a separate data model for seller/service information.
- **Complexity:** Medium.
- **Cost:** Fiverr states MCP search is free; hiring costs remain marketplace-priced.
- **Compliance:** MCP seller search is not a client job/opportunity feed. Check whether and how seller profile details may be stored in a commercial CRM before persisting them.

### P2.4 Clutch and Wellfound access

- **Business value:** Agency-directory or startup/job intelligence if providers offer a suitable feed.
- **Dependencies:** Provider partnership, licensed dataset/API, access credentials and field-level rights.
- **Complexity:** Medium–High.
- **Cost:** Likely commercial data license or partner terms; no quote verified.
- **Compliance:** No scraping. Retention/attribution and commercial reuse must be explicit.

### P2.5 GST GSP, Udyam, Startup India and licensed directories

- **Business value:** Add verified tax/registration enrichment or business registry data, where available.
- **Dependencies:** GSP credentials/base URL and agreement; approved Udyam or Startup India feed; source license and API endpoints.
- **Complexity:** Medium–High.
- **Cost:** GSP lookup charges, licensing and quotas.
- **Compliance:** GST taxpayer lookup is not a nationwide new-registration feed; use only one-GSTIN or other explicitly approved scope.

## P3 — Advanced intelligence capabilities

| Feature | Business value | Dependencies | Complexity | Cost / compliance |
|---|---|---|---|---|
| Opportunity intelligence automation | Rank and route real authorized project opportunities | Approved opportunity feeds; normalized Opportunity model; evidence/expiry; CRM mapping | High | Provider licensing and marketplace restrictions |
| Stronger lead scoring | Prioritize organizations using complete verified signals | Freshness, source reliability, contact evidence, explicit score versioning | Medium | Avoid inferring facts from incomplete/unverified data |
| Source freshness and coverage analytics | Distinguish source available, imported, reconciled and verified coverage | Correct counters, per-source timestamps, regional dimensions | Medium | No false “nationwide complete” claims |
| Branch/campus and parent graph | Correctly separate locations while linking parent organizations | Canonical ID matching, address/geo, manual review, merge history | High | Avoid merging by proximity alone |
| Advanced dashboards/analytics | Improve conversion and data quality reporting | Clean CRM stages, complete activity and usage telemetry | Medium | Avoid presenting estimated usage as invoiced spend |

## Recommended sequencing

1. **P0 controls first** — pause isolation, central enqueue guard, stale leases/schedulers and SSRF/robots.
2. **P1 reliability second** — accurate provider budgets, true data coverage, contacts, source freshness and test coverage.
3. **P2 platform access third** — only after provider-specific terms, account approvals and commercial-use permission are documented.
4. **P3 product expansion fourth** — build on trustworthy source/evidence foundations.

## Approval gate

This roadmap is not an execution order or permission to modify the application. No item above was implemented during the audit. Await explicit approval before beginning any code, configuration, queue, provider or database change.