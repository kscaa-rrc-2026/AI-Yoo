# DocFlow — Integrated Build: Parts A + B + C + D

This branch (`integration/full`) contains a **single, runnable NestJS + TypeORM monolith**
that wires all four independently-built modules into the working product described in the
Product Development Plan, and proves the whole workflow end-to-end.

> **Status: WORKING.** A zero-infra end-to-end test (`npm run smoke:full`) boots a real
> embedded Postgres + the real app and drives the actual cross-module flow —
> **20/20 checks pass.** `nest build` is clean and Part A's unit tests pass.

## What runs, for real

The integrated app lives under `docflow/` (one npm-workspaces monorepo). Every module was
brought onto the shared conventions (NestJS 10, TypeORM, `@docflow/shared-types`) without
losing its domain logic:

| Part | Module | How it was integrated |
|------|--------|-----------------------|
| **A — Auth** | `modules/auth` | Used as-is; it is the single identity source. Its `JwtAuthGuard`, `@CurrentUser`, RBAC and `assertClientScope` feed B/C/D. |
| **B — Engagements** | `modules/engagements` | Ported domain engine (unchanged logic) behind real **TypeORM adapters**; the checklist-clone now seeds the shared `document_requests` table in one transaction. |
| **C — Documents** | `modules/documents` | Ported service/domain verbatim; wrote the four missing port adapters — **TypeORM repository**, local-disk object storage (GCS stand-in), inline scanner, and the **event bridge** onto the notification bus. |
| **D — Notifications + Reporting** | `modules/notifications`, `modules/reporting` | DB-backed notifications + listener on the **real** document event; five reports + the pending-client-notifications panel as real SQL. Mocks replaced by real A/B/C. |

### The end-to-end flow the test proves
`admin login (A)` → `create client + engagement (B)` → **checklist cloned into
`document_requests`** → `engagement_started` notification to the client (D) → `client uploads
PAN (C)` → inline scan → `submitted` → `document_submitted` notification to staff (D) → `staff
verifies (C)` → `document_verified` notification to the client (D) → `progress = 50% (B)` →
`reports (D)` → client is correctly **403'd** from staff reports (A scoping).

## The mismatches that were reconciled (previously flagged, now fixed here)

1. **Event name drift** — C emitted `document.status_changed`, D listened for
   `document.status-changed`. Now both use one constant in `shared-types`
   (`DOCUMENT_STATUS_CHANGED_EVENT`).
2. **Event payload gap** — D needed `documentTypeName` + a resolved `recipientUserId`; C
   emitted neither. The **event bridge** (`modules/documents/adapters/document-events.bridge.ts`)
   enriches C's minimal event before it reaches D.
3. **Identity contract** — A's `AuthenticatedUser` is mapped to B's `ActorIdentity` and C's
   `Actor` at the controller boundary (`common/actor-map.ts`); A is the source of truth.
4. **Enum drift** — `EngagementStatus`/`DocumentRequestStatus`/etc. unified in `shared-types`;
   B's engine now writes the spec's `collecting_documents` (was the non-spec `active`).
5. **Missing base table** — nobody created `document_requests`; the unified migration
   (`migrations/1730000000000-InitDomain.ts`) owns it plus all of B's and C's tables.
6. **Notification enum gap** — the unified schema includes `document_submitted`.

## Run it yourself

```bash
cd docflow
npm install
npm run build:types
npm run smoke:full      # embedded Postgres, no Docker → expect 20/20 passed
```

For a live server with the browser console: `npm run serve:dev` (Part A surface today).

## Honest remaining work (deliberately not faked)

These are production-hardening items, not blockers to the working flow:
- **Object storage** is local-disk; swap `LocalObjectStorage` for the GCS adapter (spec 6.1).
- **Malware scan** runs inline + auto-passes; swap `SyncMalwareScanner` for the BullMQ/ClamAV
  worker (needs Redis) for the async design in spec 4.1.
- **Deadline reminders** run on-demand (`POST /notifications/dev/run-deadline-check`); wire the
  BullMQ 7/3/1-day schedule (spec 4.4) when Redis is available.
- **React portals** (Part D's client-portal, and the staff portal) exist on their source
  branches; pointing them at this API (base URL + the real `/auth/login` token) is the last
  wiring step.
- Master-data (engagement types, document types, checklist templates) has no admin CRUD yet —
  seeded directly for now.

Every module's original code remains on its own branch; this branch integrates them
additively. Nothing was silently rewritten — ports were implemented and contracts reconciled.
