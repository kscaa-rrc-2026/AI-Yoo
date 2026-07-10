# docflow — Part D (Notifications, Client Portal & Reporting)

This is Engineer D's slice of the Document Collection & Tracking Platform (see the Product
Development Plan and Phase 1 breakdown this repo was built from). Parts A (Auth), B
(Engagement & Checklist Engine), and C (Document Workflow & Storage) are being built
independently by other engineers and are **not** in this repo — this slice runs standalone
against in-memory mocks of their APIs so it can be built, run, and demoed without waiting on
them. See `docs/api-contracts-part-d.md` for exactly what's mocked and how to swap in the real
modules at integration time.

> **Note on this build:** this codebase was written without a local Node.js/npm runtime
> available, so it has not been installed or run yet. Everything below is what to do first once
> Node is available — treat this as unverified until you've actually run it.

## What's here

- `apps/api` — NestJS backend. Owns the real `notifications` table/module and the `reporting`
  module. Also hosts in-memory mocks standing in for Parts A/B/C (`src/mocks/`).
- `apps/client-portal` — mobile-first React app for clients (checklist, upload, reuse prompts,
  deadline banner, bell).
- `apps/staff-portal` — staff shell with the bell icon + the five reports + the "Pending client
  notifications" safety-net panel. The engagement-list/checklist screens are a placeholder —
  those are owned by Engineers B/C.
- `packages/shared-types` — enums/DTOs frozen per the plan's API contract checklist (§8.2),
  imported by every app so nobody drifts on shapes.
- `packages/notification-ui` — the bell icon + dropdown, shared by both portals.
- `infra/docker-compose.yml` — local Postgres + Redis for the API.

## Prerequisites

- Node.js 20+ and npm 10+ (not installed on the machine this was built on — install first)
- Docker (for local Postgres/Redis), or point `apps/api/.env` at your own instances

## First run

```bash
# 1. Install all workspace deps
npm install

# 2. Build the shared packages so the apps can resolve them
npm run build --workspace=@docflow/shared-types

# 3. Start Postgres + Redis
npm run infra:up

# 4. Configure the API
cp apps/api/.env.example apps/api/.env

# 5. Run the notifications-table migration
npm run typeorm --workspace=@docflow/api -- migration:run

# 6. Start everything (three terminals, or your preferred process manager)
npm run dev:api      # http://localhost:3000/api/v1
npm run dev:staff    # http://localhost:5173
npm run dev:client   # http://localhost:5174
```

Copy `apps/staff-portal/.env.example` → `.env` and `apps/client-portal/.env.example` → `.env`
if the API isn't on `localhost:3000`.

## Logging in (mock auth — Part A isn't built yet)

There's no self-signup (by design, Section 3.1). Seeded mock accounts, password ignored by the
mock auth stand-in (any value works):

| Portal | Email | Role |
|---|---|---|
| Staff | partner@zunaca.example | Admin |
| Staff | manager@zunaca.example | Manager |
| Staff | staff1@zunaca.example | Staff (assigned to eng-1) |
| Staff | staff2@zunaca.example | Staff (assigned to eng-2) |
| Client | sabjansab@example.com | Primary contact, ITR engagement |
| Client | accounts@zunatextiles.example | Primary contact, GST + Audit engagements |

The login screens show a dev picker listing these automatically.

## Exercising the notification flow end-to-end

1. Sign into the client portal as `sabjansab@example.com`, upload the pending "Aadhaar" item.
2. Sign into the staff portal as `staff1@zunaca.example` — the bell should show an unread
   "new upload" notification.
3. (Reporting is Admin/Manager only — sign in as `partner@zunaca.example` to see `/reports`.)
4. As Admin, click "Run deadline check now" on the Reports page to force the BullMQ deadline
   job immediately instead of waiting for its daily 07:00 IST schedule — `eng-2` is seeded
   overdue on purpose so this produces an escalation notification right away.

## What's intentionally not built here

Per Section 8.1, this repo does not include: auth/JWT issuance, the engagement/checklist CRUD
screens, real file upload + malware scanning + GCS storage, or the document verify/reject
staff UI. Those are Parts A/B/C. See `docs/api-contracts-part-d.md` for the exact seams and
swap points once those land.
