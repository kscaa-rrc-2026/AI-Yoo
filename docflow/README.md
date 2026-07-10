# DocFlow — Document Collection & Tracking Platform

Modular monolith for a multi-engagement CA practice (spec: *Product Development Plan v1.0*).
One deployable NestJS backend, cleanly split into per-engineer modules, with a shared-types
package consumed by the API and (later) both React portals.

> **Current status:** **Part A — Auth & User Management — implemented.** Parts B, C, D are
> scaffolded as empty module slots and are not built yet (awaiting review sign-off).

## Repository layout

```
docflow/
├─ apps/
│  └─ api/                     # NestJS modular monolith
│     └─ src/
│        ├─ common/            # shared guards, decorators, DTOs, scope helper
│        ├─ config/            # typed env config
│        ├─ migrations/        # TypeORM migrations (Part A: InitAuth)
│        ├─ modules/
│        │  └─ auth/           # PART A — users, sessions, admin_audit_log, JWT, 2FA, RBAC
│        ├─ seed/              # one-time admin seed
│        ├─ data-source.ts     # TypeORM DataSource (app + CLI)
│        └─ main.ts
├─ packages/
│  └─ shared-types/            # enums + DTO interfaces — the contract (spec 1.2)
├─ docs/api-contracts.md       # source of truth for module interfaces (spec 8)
├─ docker-compose.yml          # local Postgres + Redis
└─ .env.example
```

## What Part A delivers (spec §3)

- **Two login flows, one users table** split by `user_type` (staff vs client).
- **Staff login** with email + password + **mandatory TOTP 2FA** (setup + confirm flow).
- **Client login** with email + password, **no self-signup** — accounts are provisioned by
  staff, which returns a **one-time temporary password** (delivered out-of-band; the system
  has no notification channel by design, spec §4.4).
- **Forced password change** on first login; temp passwords are single-use and expire
  (default 7 days).
- **Staff-assisted password reset** — issues a fresh temp password and revokes sessions.
- **RBAC** (Admin/Partner, Manager, Staff/Article, Client-Primary, Client-Delegate) enforced
  via a permission matrix + guards.
- **JWT access + rotating refresh tokens**; refresh tokens are hashed and tracked as
  **device-aware sessions** with "log out other sessions".
- **Account lockout** after repeated failed attempts; password complexity policy.
- **`admin_audit_log`** — append-only record of provisioning, role changes, resets, 2FA, etc.
- **`assertClientScope()`** helper so Parts B/C/D enforce row-level `client_id` isolation.

## Prerequisites

- Node.js 20+ (verified on Node 24)
- `npm` (workspaces)
- For the full dev server: Docker (local Postgres + Redis) **or** your own Postgres 15.
  Not needed just to test — see below.

## ✅ Test it right now (no Docker, no Postgres install)

Part A ships an end-to-end smoke test that spins up a real, throwaway PostgreSQL
(embedded — downloaded automatically, no Docker), runs the migration, boots the actual
NestJS API, and drives the real auth flows over HTTP:

```bash
cd docflow
npm install
npm run build:types
npm run smoke:api
```

Expected result: **`16 passed, 0 failed`**, covering: unauthenticated 401s, admin login,
`/auth/me`, refresh-token rotation, staff-provisioned client accounts + one-time temp
password, forced password change, password-policy rejection, client RBAC (403 on staff
routes), and full staff 2FA setup → enforcement. Unit tests: `npm run test:api`.

## Setup (full dev server)

```bash
cd docflow
cp .env.example .env            # then edit secrets

# 1. Start infra
docker compose up -d

# 2. Install deps (root installs all workspaces)
npm install

# 3. Build the shared-types package (the API imports it)
npm run build:types

# 4. Run migrations (creates users, sessions, admin_audit_log)
npm run migration:run

# 5. Seed the first admin (uses SEED_ADMIN_* from .env)
npm run seed:admin

# 6. Run the API
npm run dev:api                 # http://localhost:3000/api/v1
```

## Smoke test (once running)

```bash
# Log in as the seeded admin (mustChangePassword = true on first login)
curl -sX POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@firm.example","password":"ChangeMe!12345"}'

# → { accessToken, refreshToken, mustChangePassword: true, expiresIn }
# Use the accessToken as: Authorization: Bearer <token>
```

Typical first-run sequence for a staff user:
1. `POST /auth/login` → get tokens (`mustChangePassword: true`).
2. `POST /auth/change-password` → set a real password.
3. `POST /auth/2fa/setup` → scan the `otpauthUrl` QR in an authenticator app.
4. `POST /auth/2fa/confirm` with the 6-digit code → 2FA now mandatory on future logins.

## Tests

```bash
npm run test:api        # unit tests for password policy + TOTP
```

## How the other parts plug in (spec §8)

Parts B/C/D each add a NestJS module under `apps/api/src/modules/` and register it in
`app.module.ts`. They consume Part A **only** through:
- the exported `AuthModule` providers (`UsersService`, `AuditService`),
- the global `JwtAuthGuard` + `@CurrentUser()` for identity,
- `@RequirePermissions()` for authorization,
- `assertClientScope()` for client row-level isolation.

They never read or write Part A's tables directly. See `docs/api-contracts.md`.
```
