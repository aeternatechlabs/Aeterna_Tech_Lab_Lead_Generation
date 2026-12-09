# Project Opportunity Discovery

The Project Opportunity Discovery module is an admin-only extension of Aeterna CRM.
It keeps opportunity review and sales stages separate from the existing company,
business and college lead workflows.

## Current functionality

- Admin-entered opportunities and project URL references. URLs are stored as references; the application does not crawl or scrape them.
- Authorized CSV import (maximum 1,000 rows and 750 KB per request).
- Duplicate detection using normalized source URLs, or source + title + client identity when no URL is supplied.
- Editable Aeterna technology capability profile, stored in MongoDB.
- Explainable relevance score: technology match (30), category match (25), scope suitability (20), budget suitability (15), clarity and recency (10).
- Review states: pending, qualified, rejected.
- Separate opportunity sales stages: new, contacted, meeting, proposal, won, lost.
- Audit log entries for create, review, pipeline, capability and connector-readiness changes.

## API

All routes below are protected by the existing admin authentication and admin role middleware.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/opportunities/dashboard` | Opportunity summary and pipeline counts |
| GET | `/api/opportunities` | Search and filter opportunities |
| POST | `/api/opportunities` | Create a manual opportunity |
| POST | `/api/opportunities/import-csv` | Import authorized CSV data using `{ "csvText": "..." }` |
| GET / PATCH | `/api/opportunities/capabilities` | Read/update capability profile and rescore records |
| POST | `/api/opportunities/score-preview` | Preview score for a candidate payload |
| GET | `/api/opportunities/connectors` | Read connector readiness |
| PATCH | `/api/opportunities/connectors/:code` | Update credential/permission verification state |
| POST | `/api/opportunities/collect` | Guarded collection trigger; currently refuses because adapters are not implemented |
| GET | `/api/opportunities/:id` | Read opportunity detail |
| PATCH | `/api/opportunities/:id/review` | Qualify or reject |
| PATCH | `/api/opportunities/:id/pipeline` | Update sales stage and follow-up data |

## Connector safety

Connector state labels are `integration_pending`, `credentials_required`,
`permission_required`, `configured`, `disabled`, and `error`. Upwork, Freelancer,
LinkedIn and Startup India are intentionally seeded with `integration_pending` and
`integrationImplemented=false`. Supplying an API key does not implement an adapter,
verify rights, or authorize data collection. Explicit enablement is rejected while
an approved adapter is absent. The collection endpoint therefore queues no work and
makes no external requests.

`Backend/.env.example` contains empty future credential placeholders only. Do not
copy real credentials into source control. Current manual and CSV workflows do not
require those variables.

## CSV columns

`title,description,category,opportunityType,sourceName,sourceUrl,clientName,clientWebsite,industry,technologies,requiredSkills,scope,budgetMin,budgetMax,currency,budgetPeriod,permissionConfirmed,permissionEvidence,location`

List values such as technologies and required skills can be comma- or semicolon-
separated within their cell. Non-test rows require `permissionConfirmed=true` (or
`yes` / `1`) and a non-empty `permissionEvidence` value.

## Validation commands

```bash
cd Backend && npm run build && npm test
cd Frontend && npm run lint && npm run build
```