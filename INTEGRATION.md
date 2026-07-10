# DocFlow — Integration Status: Parts A + B + C

This branch (`integration/abc`) brings the three independently-built modules into **one
repository, non-destructively** — no module's code was rewritten. It is an honest snapshot
of where integration actually stands, plus the concrete plan to finish it.

> **Read this first:** the three parts currently **do not run as one application.** They were
> each built to a different structure, framework, and set of type contracts (the Phase-0
> "shared skeleton" in spec §1.3/§8 was never frozen). Co-locating them is step one; the
> convergence work below is step two and needs sign-off from each module's author.

## What's in this branch

| Part | Owner area | Location | Framework | Persistence | Status |
|------|-----------|----------|-----------|-------------|--------|
| **A — Auth & User Mgmt** | users, sessions, JWT, RBAC, audit | `docflow/` (npm-workspaces monorepo) | NestJS 10 (CommonJS) | TypeORM entities + migration | Runs standalone; verified 16/16 e2e |
| **B — Engagement & Checklist** | clients, engagements, templates, checklists | `part-b-engagement-checklist/` | none — pure ESM TS domain library | raw SQL (`migrations/001_*.sql`) | Domain engine + tests; no HTTP/DB wiring |
| **C — Document Workflow** | client_documents, requests, status history, storage | `apps/api/` (repo root) | NestJS 11 (CommonJS) | ports/hexagonal — **no concrete DB adapter yet** + raw SQL | Module + local-test-server; ports unimplemented |

## The gaps that block a runtime stitch

These are the concrete mismatches. Each needs a team decision, not a unilateral rewrite.

1. **Framework & module system**
   - A = NestJS 10 / CommonJS · C = NestJS 11 / CommonJS · B = no framework / **ESM**.
   - Target: one NestJS app (pick v11). B stays a framework-agnostic domain package that a
     thin Nest `EngagementsModule` wraps. Reconcile B's ESM vs the app's CommonJS (either
     compile B to dual output, or align the app to ESM).

2. **Identity contract (the A→B, A→C seam)** — three names for the same thing:
   - A issues `AuthenticatedUser { id, userType, role, clientId, permissions, sessionId }`.
   - B expects `ActorIdentity { userId, clientId?, roles[] }`.
   - C expects `Actor` (in `documents/domain.ts`).
   - Target: **A is the source of truth.** Define the actor shape once in a shared package
     and have B and C consume it. A already exposes `AuthenticatedUser` + a global
     `JwtAuthGuard` + `assertClientScope()` for exactly this.

3. **Status enums diverge** (spec §2.2 says define once, §8.2 rule 9):
   - `EngagementStatus`: A/shared-types = `not_started|collecting_documents|under_review|completed|on_hold`; B = `draft|active|completed|cancelled`. **Must be unified.**
   - `DocumentRequestStatus`: A/shared-types = `pending|submitted|verified|rejected|waived`;
     C defines its own in `documents/domain.ts`. Align to the spec values.

4. **The B→C seam (the core workflow):** B "clones a checklist template into
   `document_requests` rows" on engagement creation; C owns `document_requests`. Today B has
   no way to call C and C has no repository to persist them. Target: define this as an
   explicit API/contract in `docflow/docs/api-contracts.md` before wiring.

5. **Persistence: three approaches, one database.**
   - A = TypeORM migrations; B & C = raw SQL. The spec (§2) is one Postgres with FK integrity
     across modules — a `document_request` must reference a real `engagement` (B) and real
     `client_document` (C). Pick ONE migration runner and one schema owner ordering
     (A → B → C, matching the dependency graph in spec §8.1). C's repository ports need a
     concrete TypeORM (or chosen-ORM) adapter.

6. **Directory layout:** `docflow/` monorepo vs `part-b-*/` vs root `apps/`. Target: collapse
   into the `docflow/` monorepo — `apps/api/src/modules/{auth,engagements,documents,...}` +
   `packages/{shared-types,engagement-domain}` — per spec §1.3.

## Proposed convergence plan (Phase-2 integration, spec §7)

1. **Freeze the shared contract** (½ day, all 4): move the actor shape + all status enums into
   `packages/shared-types` (A already has the skeleton). Everyone imports from there.
2. **Adopt one skeleton:** promote `docflow/` to the repo root monorepo; move C's
   `documents` module in as `apps/api/src/modules/documents`; wrap B as
   `packages/engagement-domain` + a Nest `engagements` module. Standardise on NestJS 11.
3. **One migration chain:** A → B → C, single runner. Add C's DB adapter implementing its
   repository ports against the real schema.
4. **Wire the seams:** A's guard feeds identity to B & C; B's checklist-clone calls C's
   request-creation contract; C's `document.status_changed` event feeds Part D notifications.
5. **End-to-end test:** create engagement (B) → client uploads (C) → staff verifies (C) →
   audit/identity (A) — the Phase-2 exit criterion in spec §7.

## What is safe to merge from this branch today

- All three codebases co-existing in one repo (done here) — **safe, additive, nothing overwritten.**
- This document as the agreed integration backlog.

Merging this branch does **not** change how A, B, or C build or run individually. The
convergence steps above are deliberately left as reviewable work items, not silent rewrites.
