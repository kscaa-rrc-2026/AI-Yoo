# Part D — API Contracts & Integration Seams

Scope: Engineer D owns `notifications`, the in-app bell UI in both portals, the client-facing
React app, and staff reporting dashboards (see Product Development Plan §8.1 and the Phase 1
breakdown). This document is the source of truth for what Part D exposes, what it currently
mocks in place of Parts A/B/C, and exactly what has to change when those modules land for real.

## What Part D exposes (real, not mocked)

Base path: `/api/v1`

| Method | Path | Notes |
|---|---|---|
| GET | `/notifications` | Paginated (`{ data, total, page, pageSize }`), scoped to the caller |
| GET | `/notifications/unread-count` | `{ count }` |
| POST | `/notifications/:id/read` | 403 if the notification isn't the caller's |
| POST | `/notifications/read-all` | |
| POST | `/notifications/dev/run-deadline-check` | Admin-only manual trigger for the BullMQ job |
| GET | `/reports/completion-rate-by-engagement-type` | Admin/Manager only |
| GET | `/reports/bottlenecks` | Admin/Manager only |
| GET | `/reports/overdue-items` | Admin/Manager only |
| GET | `/reports/staff-workload` | Admin/Manager only |
| GET | `/reports/client-responsiveness` | Admin/Manager only |
| GET | `/reports/pending-client-notifications` | Admin/Manager only — Section 5.1 safety-net panel |

All shapes are defined once in `packages/shared-types` (`NotificationType`, `Notification`,
the five `*Row` report DTOs) — import them, don't redeclare them.

## What Part D currently mocks (stand-ins for A/B/C — Section 8.2 checklist item 10)

Everything under `apps/api/src/mocks/` is temporary. It exists so Part D can be built and
demoed without waiting on the other three engineers, per the Phase 1 doc's Phase 1 guidance:
"Engineers B, C, and D build against a mocked version of Engineer A's auth middleware... during
Phase 1... swap in the real thing at Phase 2."

| Mock file | Stands in for | Swap instructions |
|---|---|---|
| `mock-auth.guard.ts`, `mock-auth.controller.ts` | Part A (Auth & User Management) | Replace `MockAuthGuard`'s token lookup with real JWT verification against Part A's issued access token. `CurrentUser()` and every controller using it stays unchanged — they only depend on `req.user` being an `AuthUser`. |
| `mock-engagements.service.ts`, `.controller.ts` | Part B (Engagement & Checklist Engine) | Replace the in-memory arrays with HTTP calls (or, once merged into one NestJS app, direct service injection) into Part B's real `EngagementsService`. Keep the method signatures (`listEngagementsVisibleTo`, `getEngagementById`, `getChecklist`) — Part D's reporting/notification code only calls through this interface. |
| `mock-documents.service.ts`, `.controller.ts` | Part C (Document Workflow & Storage) | Replace the in-memory `document_requests` mutation with real calls into Part C's `DocumentRequestsService`. **Keep emitting `document.status-changed` on every transition** — Part D's `NotificationTriggersListener` is written against that event name and payload shape (`DocumentStatusChangedEvent` in shared-types) and needs zero changes if Part C emits the same event. |
| `mock-data.seed.ts` | Seed data for all of the above | Delete once real modules own their own seed/migration data. |

## Integration seams (mirrors the Phase 1 doc)

1. **B → C**: engagement creation cloning the checklist into `document_requests`. Part D isn't
   on this seam directly but the reporting module reads the resulting `document_requests` rows,
   so a shape change here needs a corresponding fixture update in `mock-data.seed.ts` until
   integration, and a schema check on `packages/shared-types/src/entities/document.ts` after.
2. **C → D**: status-change events (`document.status-changed`) that generate notification rows.
   This is Part D's real dependency — see `notification-triggers.listener.ts`. Event contract
   lives in `packages/shared-types/src/dto/notifications.dto.ts`
   (`DocumentStatusChangedEvent`, `EngagementCreatedEvent`).
3. **A → B/C**: actor identity on every audited write (`changed_by_user_id`,
   `changed_by_source`). Part D doesn't write to `document_status_history` (owned by Part C) but
   `NotificationsService.create` always stamps `recipientUserId` from an `AuthUser` resolved by
   the auth guard — same pattern, same swap point.
4. **All → shared-types**: status enums and the pagination envelope. Defined once in
   `packages/shared-types`, imported everywhere. Do not redeclare `DocumentRequestStatus`,
   `EngagementStatus`, or `PaginatedResponse` inside any app.

## Known simplifications versus the full plan (call out explicitly, don't let them go unnoticed)

- The mock document-workflow layer doesn't do real file storage/malware scanning — `client-upload`
  just flips status to `submitted`. Real upload UX (file picker → GCS signed URL → ClamAV scan →
  status flip) is Part C's job; the client portal's `UploadSheet` component is written to accept
  a `File` object so wiring in a real upload call is a one-function change in `lib/api.ts`.
- `reuse-suggestion` / "confirm reuse" in the client portal calls the same `client-upload`
  endpoint as a fresh upload, because the mock doesn't model linking to an existing
  `client_documents` row (that linkage is Part C's `client_document_id` field). Once Part C
  exists, add a distinct `POST /document-requests/:id/reuse` endpoint and point
  `ReuseSuggestionPrompt`'s `onConfirmReuse` at it instead of `clientUpload`.
