# Aeterna Tech Labs — Integration Status

**Audit date:** 5 December 2026  
**Scope:** Connector implementation, configuration, operational evidence, access restrictions and next required action. Credentials are reported only as present/absent; secret values are never recorded.

## Internal registry and data-source integrations

| Integration | Code / endpoint | Credentials | Permission / terms | Operational evidence | Status | Next action |
|---|---|---|---|---|---|---|
| data.gov.in MCA Company Master | `integrations/dataGovMca.client.ts`; company sync worker | Key present | Official OGD dataset; confirm current resource license/terms for downstream use | 2,841 company records; recent successful 50-row jobs; last success 4 Dec 2026 | PARTIAL | Reconcile data counts, state cursors, stale errors and source freshness; do not treat snapshot as a daily feed |
| Exa Search | `integrations/exa.client.ts`, search provider registry | Key present | Provider terms/pricing require current account confirmation | Redis health healthy; recent success timestamp; 5 pending candidates all from Exa | PASS | Test one approved search only after authorization; confirm budget/quota billing model |
| Brave Search | `integrations/brave.client.ts` | Key absent | Developer account/key required | No provider health key; manager skips unconfigured provider | BLOCKED | Provision key and review plan/budget, then test only with explicit approval |
| Serper | `integrations/serper.client.ts` | Key present | Plan/usage terms require account confirmation | Redis health healthy; recent success timestamp | PASS | Verify actual account quota/pricing and run controlled approved health test |
| Tavily Search | `integrations/tavily.client.ts` | Key present | Account quota currently exhausted; HTTP 432 recorded | Redis health disabled/quota_exhausted; Source disabled; last failure 5 Dec | FAIL | Fix provider/global-state coupling; recover only after account/usage status checked and explicit approval |
| Tavily Extract | `tavily.client.ts`, enrichment service | Key present | Same quota/account state | Recent EnrichmentJobs failed with HTTP 432 | FAIL | Same as Tavily Search; ensure it does not disable unrelated providers or all automation |
| Firecrawl | `integrations/firecrawl.client.ts` | Key present | API terms, retention and spend need account review | Historical `firecrawl` contact records and last-success health; counters 0 despite calls | PARTIAL | Wire request/credit/cost telemetry, test extraction in approved small scope |
| Direct HTTP | `services/enrichment.service.ts` | No API key | Website terms/robots policy and SSRF safety required | Historical official_website contacts; no live fetch performed in audit | PARTIAL | Add SSRF protection, redirect revalidation and robust robots behavior before operational rollout |
| Hunter | `integrations/hunter.client.ts` | Key absent | Provider account/terms required | Called as optional enrichment path; currently no key | BLOCKED | Decide whether approved use justifies cost; otherwise keep disabled |
| GST GSP | `integrations/gstProvider.client.ts` | `GST_API_KEY` and base URL absent | Authorized GSP agreement needed | Single-GSTIN lookup function exists but no call-site found; zero GSTIN in businesses | BLOCKED | Integrate only into an authorized one-GSTIN verification flow; not a bulk discovery feed |
| Udyam | source definition and validation support | No dedicated API credential | Dataset/API access and commercial license unresolved | `manual_csv_only`/permission required; zero Udyam numbers stored | BLOCKED | Obtain official downloadable dataset or data access agreement; preserve source year/license |
| OSM regional extracts | `integrations/osm.connector.ts` | No credential | ODbL-1.0 and attribution implemented | 227 OSM businesses and 78 OSM-origin colleges; OSM source is regional/manual-only | PARTIAL | Import approved regional extracts with attribution and region freshness tracking |
| Education directories | `educationDirectory.connector.ts`, CSV import | No API key required for admin CSV | Official source dataset terms and academic year must be retained | 84 colleges; source mix includes AISHE5, NIRF1, OSM78 | PARTIAL | Import official datasets separately, preserving AISHE/UGC/AICTE/NIRF as non-equivalent evidence |
| Google Places | `googlePlaces.client.ts` | API key absent | Explicit `GOOGLE_PLACES_APPROVED=true` plus permitted storage use required; current source is storage-restricted | Source disabled; bulk import controller rejects persistent feed use | BLOCKED | Keep disabled. Reassess only with written terms/legal approval and appropriate permitted use |
| Apify | No connector found | Token absent | Actor permission and data licensing required | No implementation, actor config or cost controls found | MISSING | Do not add generic scraper actors. Consider only a licensed, reviewed actor and bounded budget |

## Professional networks, marketplaces and directories

| Platform | API / access availability | Repo implementation | Credentials / approval | Allowed data and important restrictions | Status / next action |
|---|---|---|---|---|---|
| LinkedIn | Official APIs exist, but product scopes and access require explicit approvals; there is no unrestricted member/profile bulk API | Source catalog lists LinkedIn as permission-required and public profile URL reference only; no API client | No client ID; no app approval evidence | Do not assume member profile, email, jobs or bulk company/contact rights. Each API product's approved use and retention terms must be checked | **BLOCKED** — obtain product-specific approval and data-use permission; implement only approved endpoints |
| Upwork | Official GraphQL/API docs include Search and Job Posts; every new API key request is reviewed. Upwork Help currently says API use is for personal/internal use and commercial use is not supported | No Upwork API client or route; future connector seed only in opportunity module | API key absent; no developer app approval evidence | Current support guidance says personal/internal use only and commercial use is unsupported; the API Terms page also indicates newer API & MCP Terms may supersede the older API Terms. Aeterna must not assume it can use job data as a commercial CRM feed | **BLOCKED** — obtain written confirmation of a suitable commercial/API & MCP agreement before designing or storing Upwork data |
| Freelancer | No verified official project-feed access or approval evidence in this repository | Connector seed only; `integrationImplemented=false`; no API client | Key absent | API and commercial-use scope need direct provider confirmation | **BLOCKED** — confirm official developer access and commercial terms before implementation |
| Fiverr | Official Fiverr MCP supports seller/freelancer discovery and seller-related tools; this is not evidence of a client-project/jobs feed | No Fiverr connector/client | No app or API integration | Seller directory data and client job/opportunity discovery are different products; do not treat seller-search MCP as a source of freelance client projects | **MISSING** for project opportunities; potential seller-intelligence integration needs separate terms/data design |
| Clutch | No verified official API/partnership permission in repo | No connector/client | No partner key/approval evidence | Directory listing reuse and commercial retention must be licensed or otherwise authorized | **BLOCKED** — contact provider for data access/licensing; do not scrape |
| Wellfound | No verified official API/partnership permission in repo | No connector/client | No credentials/approval evidence | Company/startup and job information access needs provider-specific permission and retention confirmation | **BLOCKED** — verify official integration/partner path |
| Startup India / BHASKAR | Source definition says aggregate public dataset is not a complete startup directory; automated profile ingestion disabled pending authorized feed | No connector/client | No feed/API approval evidence | Aggregate numbers are not equivalent to a company-level startup discovery feed | **BLOCKED** — obtain approved dataset/feed; current source remains manual/permission-only |
| IndiaMART | Source entry requires written commercial data/API agreement | No connector/client | No agreement evidence | No automated directory extraction until provider permission | **BLOCKED** — obtain written API/data agreement |
| Justdial | Source entry says automated scraping requires explicit API authorization | No connector/client | No API approval | No scraping or bulk reuse absent permission | **BLOCKED** — approved feed only |

## Platform policy references reviewed

The following official documents/pages were reviewed for integration feasibility, not to infer permissions for Aeterna:

- LinkedIn API access overview: <https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access> (accessed 5 Dec 2026). Product access and application review determine which APIs an app can use.
- Upwork Developer portal: <https://www.upwork.com/developer> and <https://developers.upwork.com/> (accessed 5 Dec 2026). API app/key registration and approval are required.
- Upwork API Documentation: <https://www.upwork.com/developer/documentation/graphql/api/docs/index.html> (accessed 5 Dec 2026). API key requests are reviewed; API documentation notes restrictions including a 24-hour maximum cache window.
- Upwork Help — How to request an API key: <https://support.upwork.com/hc/en-us/articles/115015857647-How-to-request-an-API-key-from-Upwork> (accessed 5 Dec 2026). Current guidance says the API is for personal/internal use only, commercial use is unsupported, key requests are reviewed, and there is no third-party developer sandbox.
- Upwork Legal Center: <https://www.upwork.com/legal> (accessed 5 Dec 2026). The current API Terms page notes that agreeing to API & MCP Terms supersedes the older API Terms; obtain written confirmation of the agreement applicable to Aeterna before integration.
- Fiverr official MCP: <https://mcp.fiverr.com/> and Fiverr Help Center MCP guide (accessed 5 Dec 2026). The documented MCP tools focus on seller discovery, seller profile, gigs and reviews; this does not establish a client-project feed.
- Official Ministry of Home Affairs Annual Report 2025–26: <https://www.mha.gov.in/> (accessed 5 Dec 2026), used only to confirm the current eight-UT structure for the geographic audit.

## Credentials snapshot (presence only)

| Variable | Present? |
|---|---|
| `DATA_GOV_API_KEY` | Yes |
| `EXA_API_KEY` | Yes |
| `SERPER_API_KEY` | Yes |
| `TAVILY_API_KEY` | Yes |
| `FIRECRAWL_API_KEY` | Yes |
| `BRAVE_API_KEY` | No |
| `GST_API_KEY` | No |
| `GST_PROVIDER_BASE_URL` | No |
| `HUNTER_API_KEY` | No |
| `GOOGLE_PLACES_API_KEY` | No |
| `GOOGLE_PLACES_APPROVED` | No |
| `APIFY_API_TOKEN` | No |
| `UPWORK_API_KEY` | No |
| `FREELANCER_API_KEY` | No |
| `LINKEDIN_CLIENT_ID` | No |

No credential values were read or included. No provider request was made during this audit.

## Integration rules for subsequent work

1. Implement only an official/authorized integration path; no scraping or login automation on restricted platforms.
2. Treat credentials, provider approval and commercial-use permission as three separate gates.
3. Store only fields the provider license permits; preserve source reference and retrieval timestamp.
4. Do not mix marketplace opportunity data into organisation/contact records.
5. Require separate budgets, rate limits, usage telemetry, error isolation and retention policy per provider.
6. Do not enable Google Places or Apify without explicit approval.