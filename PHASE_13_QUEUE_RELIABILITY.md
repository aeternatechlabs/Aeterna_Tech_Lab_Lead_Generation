# PHASE 13G — BULLMQ & WORKER RELIABILITY REPORT

**Date:** 2026-12-04  
**Redis:** `127.0.0.1:6379` (Ready)

## Live Queue Counts Snapshot

| Queue Name | Waiting | Active | Completed | Failed | Delayed |
|---|---:|---:|---:|---:|---:|
| `company-sync` | 0 | 0 | 59 | 16 | 1 |
| `gst-business-sync` | 0 | 0 | 0 | 1 | 1 |
| `local-business-discovery` | 0 | 0 | 1 | 1 | 1 |
| `college-sync` | 0 | 0 | 1 | 1 | 1 |
| `website-discovery` | 2 | 0 | 11 | 219 | 0 |
| `contact-enrichment` | 0 | 0 | 3 | 45 | 0 |
| `contact-verification` | 0 | 0 | 3 | 0 | 0 |
| `deduplication-analytics` | 0 | 0 | 7 | 0 | 5 |

## Findings

- **Stuck Jobs:** `0` jobs stuck in `active` across all 8 queues.
- **Worker Health (`getWorkerHealthStatus()`):** Reported `status: "offline"` at check time because standalone `npm --prefix Backend run worker` process was not running in the background.
- **Defect Fixed:** Updated `triggerSourceSync` in `Backend/src/controllers/sources.controller.ts` so `ugc`, `aicte`, and `nirf` route to `collegeSyncQueue` instead of falling through to `localBusinessQueue`.
