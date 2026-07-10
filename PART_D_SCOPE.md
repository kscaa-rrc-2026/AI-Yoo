# Part D — Notifications, Client Portal & Reporting

Everything under `docflow/` on this branch. Built independently against mocked
contracts for Auth (A), Engagements (B), and Document Workflow (C), per the
Product Development Plan §8.1 and the Phase 1 breakdown — see
`docflow/README.md` for what's here and `docflow/docs/api-contracts-part-d.md`
for the full contract + mock-to-real swap instructions.

## Ownership

- `notifications` table/module: in-app bell notifications, read/unread tracking,
  the escalating deadline-reminder cadence (7/3/1 days out, then daily overdue)
  as a BullMQ job.
- Client-facing React portal: checklist, camera/file upload, "already on file?"
  reuse prompts, deadline banner.
- Staff reporting dashboards: the five Section 5.3 reports plus the "Pending
  client notifications" safety-net panel (Section 5.1).

## Structural note

This lands under `docflow/` (matching `part-a-auth`'s convention) rather than
at repo root (Part C's convention on `main`) or as a top-level folder (Part
B's `part-b-engagement-checklist/`) — three different structural choices
exist across branches right now since each module was built solo against an
empty/divergent workspace. Reconciling into one final layout is integration
work, not done here.

## Known contract mismatches to reconcile at integration (found by comparing
against what's actually on `main` / `part-a-auth`, not just the plan doc)

- **Event name/shape**: Part C emits `document.status_changed` (underscore)
  with payload `{ requestId, engagementId, clientId, fromStatus, toStatus,
  actorId }` (see `apps/api/src/modules/documents/documents.ports.ts`,
  `DocumentEvents.emit`). Part D's listener currently expects
  `document.status-changed` (hyphen) with a richer payload including
  `documentTypeName`, `recipientUserId`, `rejectionReason` — none of which
  Part C's event carries. Part D's real listener will need to either resolve
  those fields itself (e.g. look up the document type name and the client's
  primary-contact user id from Part B/A given `clientId`/`documentTypeId`) or
  Part C's event needs to carry them. Needs a team decision, not a unilateral
  fix from either side.
- **Type system**: Part C's `domain.ts` uses plain string-literal unions
  (`type DocumentRequestStatus = 'pending' | 'submitted' | ...`), not enums.
  Part A's `docflow/packages/shared-types` *does* use TS enums, but names the
  combined role enum `UserRole` (single enum for all roles) where Part D
  assumed a `StaffRole` / `ClientRole` split. `packages/shared-types` isn't
  actually shared yet — each part still has its own local type definitions.
- **Actor shape**: Part C's `Actor` (`{ userId, clientId?, roles, source }`)
  differs from Part D's mocked `AuthUser` (`{ id, userType, staffRole,
  clientRole, clientId }`). Part A's real auth module is the source of truth
  here once merged — Part D's `MockAuthGuard` is written to swap cleanly for
  whatever Part A actually exposes (see the guard's doc comment).

None of the above blocks this branch existing — it's exactly the "stitch
together later" work the plan calls out in §8.2 (weekly contract sync,
Phase 2 integration). Flagging here so it's visible before someone opens the
merge.
