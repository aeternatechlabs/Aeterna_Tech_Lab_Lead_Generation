# Aeterna Tech Labs — Security and Compliance Audit

**Audit date:** 5 December 2026  
**Scope:** Authentication, authorization, secrets, URL fetching, source permissions, data provenance, suppression, provider terms and operational safeguards. This was not a penetration test or legal opinion.

## Overall result

**Status: FAIL.** Authentication and admin route protection are implemented, but website extraction has a material SSRF exposure risk and the robots handling is incomplete/fail-open. Public visibility is not treated as blanket permission in the source connector architecture, but several source licenses, CSV permissions and commercial reuse restrictions still need explicit evidence and retention controls.

## Authentication and authorization

| Control | Status | Evidence |
|---|---|---|
| Admin session | PASS | `auth.middleware.ts` reads configured admin cookie, verifies JWT and checks active Admin record |
| Role authorization | PASS | `admin.middleware.ts` limits admin APIs to `admin`/`superadmin` |
| Intelligence/source/jobs routes | PASS | Route groups apply auth and admin middleware |
| CRM admin routes | PASS | Protected CRM endpoints follow public form routes and are gated by auth/admin middleware |
| Opportunity routes | PASS | New opportunity route group also applies auth/admin middleware |
| Public enquiry/meeting forms | PARTIAL | Rate limiting exists; full abuse/CSRF/session tests were not run |
| Authenticated live browser workflow | NOT TESTED | No authenticated browser session was used |

## API and transport controls

- `Backend/src/app.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: strict-origin-when-cross-origin`.
- CORS is restricted to `CLIENT_URL` or the development default `http://localhost:5173`, with credentials.
- JSON and URL-encoded bodies are limited to 1 MB.
- No explicit Content-Security-Policy or Strict-Transport-Security header was observed in the inspected app middleware. Deployment-level reverse proxy/security headers were not inspected.
- The Redis-backed rate-limit middleware falls open when Redis is unavailable. That preserves app availability but weakens abuse throttling precisely when Redis is unhealthy.
- No security scan, penetration test, CSRF test, XSS test or authenticated adversarial API test was run.

## Critical issue — SSRF in website extraction

`Backend/src/services/enrichment.service.ts` obtains a website URL from the Company/Business/College record and performs server-side `fetch()` requests for robots, homepage, contact, about and other pages. The repository search did not find a complete DNS/IP allowlist, a rejection of loopback/private/link-local/cloud metadata ranges, or DNS and redirect-chain revalidation around this website fetch path.

This is a material **server-side request forgery (SSRF) risk** if an untrusted or incorrectly classified URL reaches an entity's website field through CSV import, admin entry or search results. Native HTTP redirects can also move a public URL to an internal target unless every redirect is revalidated.

No SSRF payload was sent in this audit. Required remediation before production extraction:

1. Parse/normalize only `http` and `https`; reject credentials, unusual schemes and invalid ports.
2. Resolve DNS and reject loopback, private, link-local, multicast, reserved and cloud metadata destinations for both IPv4 and IPv6.
3. Pin/verify resolved destination at connection time or use a trusted fetch proxy to prevent DNS rebinding.
4. Disable automatic redirects or revalidate every hop and destination IP.
5. Restrict outbound ports, response size, MIME types, decompression and connection time.
6. Add tests for IPv4/IPv6 private targets, DNS rebinding, redirect-to-private, metadata hosts, encoded IPs and non-HTTP schemes.

## Robots and website policy handling

`isAllowedByRobotsTxt()` currently fetches `/robots.txt`, caches the result, and checks a simple regular expression for a wildcard `Disallow: /`. If robots retrieval returns non-2xx or throws, it returns `allowed=true`. The implementation does not demonstrate a full robots parser for user-agent groups, path-specific rules, allow overrides or crawl delay.

**Status: FAIL.** Missing or unreachable robots.txt is treated as permission, not as an unknown/fail-closed state. Robots rules are not a substitute for website terms, copyright/database rights or contractual data licenses. A standards-aware robots implementation and source-specific policy record are needed.

## Source permission, licensing and retention

| Source/category | Current evidence | Status / gap |
|---|---|---|
| MCA data.gov.in | Source metadata identifies official OGD monthly snapshot; company records preserve source and source ID | PARTIAL — confirm resource license and downstream commercial reuse; Company rows have no license field |
| OSM | `osm.connector.ts` stamps `ODbL-1.0` and OpenStreetMap attribution | PASS for attribution fields; source-specific obligations and derivative database handling still need operational review |
| AISHE/UGC/AICTE/NIRF | Official portal URLs, source labels, license/attribution descriptions and source year fields | PARTIAL — each downloaded dataset's actual file license/terms and year must be retained; generic metadata is not proof of file-specific rights |
| CSV imports | Admin-only routes, `source` and source IDs; business/college support license/attribution fields | PARTIAL — no complete per-file permission declaration, license version, owner, retrieval URL and retention expiry ledger across all entity types |
| Google Places | API key absent, approval flag absent, source disabled/storage-restricted, bulk import controller rejects it | PASS |
| LinkedIn | Profile URL reference only, permission-required; no scraping adapter | PASS |
| Upwork | No connector; API terms apply and developer application/usage must match approved scope | BLOCKED — official API access does not mean commercial bulk-storage permission |
| Fiverr / Clutch / Wellfound | No connector | BLOCKED — confirm product scope, partner terms, allowed storage/retention before integration |
| Apify | No client or actor configuration; key absent | MISSING — actor licensing/permission and budget controls required |

## Contact data and personal information

- Contact documents include email/phone, source URL, public listing flag, confidence, verification method, status and optional branch association.
- The current enrichment extracts only contacts it can find in website text/structured metadata; no evidence of email address guessing was found in the reviewed extraction code.
- Contact suppression checks are implemented for email, domain, phone and entity ID, but the `suppressionentries` collection has zero records at snapshot.
- A domain MX lookup is not mailbox existence verification. A valid phone format is not evidence the number belongs to the organisation.
- No marketing/calling automation was demonstrated in the enrichment flow; CRM activity logging is separate. Do not convert public contact discovery into unsolicited campaign execution without a separate consent/legal basis and compliance review.
- No retention/erasure workflow or data-subject request handling was verified during this audit.

## Secret handling

The audit checked only Boolean presence/absence for selected `.env` keys. No secrets, passwords, access tokens or connection strings were read into the report. `Backend/.env.example` is a placeholder template. Ensure the real `.env` remains excluded from version control and use a production secret manager/rotation procedure; Git tracking could not be checked because the workspace is not a Git repository.

## Safety switches

- Google Places remains disabled and its bulk import path explicitly refuses to use it as a persistent CRM feed.
- LinkedIn, IndiaMART and Justdial source definitions are disabled/permission-required.
- Upwork/Freelancer/LinkedIn/Startup India opportunity connector seeds have `integrationImplemented=false`; explicit connector enablement is rejected while no adapter is implemented.
- No Apify connector or scraper was found.
- The main automation pause is not a dependable global safety switch because several enqueue paths bypass it (see Automation Audit).

## Required controls before production

1. SSRF-safe website fetch with redirect/DNS/IP validation.
2. Standards-aware robots behavior and a documented source-specific policy/permission model.
3. Central automatic-work gate covering all queue producers and honoring global, provider and budget state.
4. Provider-specific commercial-use and retention checks, especially professional platforms.
5. Dataset/file-level provenance and retention, including source publication date, license, attribution and permission evidence.
6. Suppression/retention/erasure operational workflow and verified outreach separation.
7. Security headers and rate-limit behavior reviewed at both application and hosting layers.
8. Controlled security test plan and independent security review.

No security remediation was performed during this audit.