# DocFlow — API Contracts (source of truth)

Per spec §1.3 and §8.2, this file is the agreed contract surface. Keep it in sync with the
NestJS DTOs in `packages/shared-types` — do not let it drift into a separate doc.

Conventions (§8.2):
- All routes under `/api/v1/...`.
- Every ID is a UUID string.
- Every list endpoint returns `{ data, total, page, pageSize }` and accepts `?page=&pageSize=`.
- Every timestamp is ISO-8601 UTC on the wire; portals render IST.
- Status enums live once in `@docflow/shared-types`.

---

## Part A — Auth & User Management  ✅ IMPLEMENTED

Owner: Engineer A. Depends on: nothing. Consumed by: B, C, D (for actor identity).

### What other modules import from Part A
From `@docflow/shared-types`: `UserType`, `UserRole`, `Permission`, `ActorSource`,
`AuthenticatedUser`, `JwtAccessPayload`, plus the auth DTO interfaces.

From `apps/api/src`:
- `JwtAuthGuard` — global auth guard (already registered app-wide via `APP_GUARD`).
- `@CurrentUser()` — injects `AuthenticatedUser` into any handler.
- `@RequirePermissions(...)` + `PermissionsGuard` — permission checks.
- `@Public()` — opt a route out of auth.
- `assertClientScope(user, resourceClientId)` — row-level client isolation helper.
- `AuditService.record(...)` — append to `admin_audit_log`.
- `UsersService` — read-only identity lookups (`findById`, `list`, ...).

> Integration rule (§1.2): B/C/D **never** query the `users` table directly. They
> receive identity through `AuthenticatedUser` and call the exported services.

### Endpoints

Auth (both portals):
| Method | Path | Auth | Body / Notes |
|---|---|---|---|
| POST | `/api/v1/auth/login` | public | `{ email, password, totpCode? }` → `TokenPair`. Staff must send `totpCode` once 2FA is enabled. |
| POST | `/api/v1/auth/refresh` | public | `{ refreshToken }` → `TokenPair` (rotating). |
| POST | `/api/v1/auth/logout` | bearer | revokes current session. 204. |
| GET | `/api/v1/auth/me` | bearer | → `UserSummary`. |
| POST | `/api/v1/auth/change-password` | bearer | `{ currentPassword, newPassword }`. 204. Clears `mustChangePassword`. |
| POST | `/api/v1/auth/2fa/setup` | bearer (staff) | → `{ otpauthUrl, secret }` (render QR). |
| POST | `/api/v1/auth/2fa/confirm` | bearer (staff) | `{ totpCode }`. Enables 2FA. 204. |
| GET | `/api/v1/auth/sessions` | bearer | → `SessionSummary[]` (device list). |
| POST | `/api/v1/auth/sessions/logout-others` | bearer | → `{ revoked }`. |

User administration (staff, permission-gated):
| Method | Path | Permission | Body / Notes |
|---|---|---|---|
| POST | `/api/v1/users/staff` | `user:manage` | `CreateStaffUserRequest` → temp-password response. |
| POST | `/api/v1/users/clients` | `client:provision` | `ProvisionClientAccountRequest` → temp-password response (shown once, delivered out-of-band). |
| GET | `/api/v1/users` | `user:manage` | `?page&pageSize&userType&clientId` → paginated `UserSummary`. |
| POST | `/api/v1/users/:id/reset-password` | `user:manage` | staff-assisted reset → new temp password. |
| POST | `/api/v1/users/:id/deactivate` | `user:manage` | 204. |
| POST | `/api/v1/users/:id/reactivate` | `user:manage` | 204. |
| POST | `/api/v1/users/:id/role` | `user:manage` | `{ role }` (staff roles only). 204. |

### Role → permission matrix
See `apps/api/src/modules/auth/rbac.ts` (`ROLE_PERMISSIONS`). Guards check permissions,
not roles, so B/C/D annotate their endpoints with `@RequirePermissions(Permission.X)`.

---

## Part B — Engagement & Checklist Engine  ⏳ NOT STARTED
Owns: `clients`, `engagement_types`, `engagements`, `document_types`, `engagement_checklists`.
Contract to be defined before Phase 1. Key seam: **engagement creation clones the checklist
template into `document_requests`** — agree this DTO with Part C first.

## Part C — Document Workflow & Storage  ⏳ NOT STARTED
Owns: `client_documents`, `document_requests`, `document_status_history`, file upload/scan/GCS.
Key seam: emits status-change events that Part D turns into notifications.

## Part D — Notifications, Client Portal & Reporting  ⏳ NOT STARTED
Owns: `notifications`, both React portals, staff reporting. Consumes A + B + C APIs.
