// ============================================================================
// Auth module contract (Part A) — the typed interface every other module and
// both portals consume. Implementation lives in apps/api/src/modules/auth.
// ============================================================================
import { ActorSource, Permission, UserRole, UserType } from './enums';
import { ISODateString, UUID } from './common';

/** Decoded JWT access-token payload. */
export interface JwtAccessPayload {
  sub: UUID; // user id
  userType: UserType;
  role: UserRole;
  /** Present only for client users — the client record they are scoped to (spec 3.1, 3.3). */
  clientId: UUID | null;
  /** Session this token belongs to, so a single session can be revoked. */
  sid: UUID;
  /** Step-up marker: unix seconds of the last successful re-auth for sensitive actions. */
  stepUpAt?: number;
}

/**
 * The authenticated principal attached to every request after the JWT guard.
 * Other modules receive this (via the shared guard) to know "who is acting" for
 * audit writes — they never re-decode the token themselves (spec 8.1 dependencies).
 */
export interface AuthenticatedUser {
  id: UUID;
  userType: UserType;
  role: UserRole;
  clientId: UUID | null;
  permissions: Permission[];
  sessionId: UUID;
  source: ActorSource;
}

// ---- Request/response DTOs -------------------------------------------------

export interface LoginRequest {
  email: string;
  password: string;
  /** Required for staff (mandatory TOTP 2FA, spec 3.1); ignored for clients. */
  totpCode?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** True when the client must change a temporary password before doing anything else. */
  mustChangePassword: boolean;
  expiresIn: number; // access token lifetime in seconds
}

export interface RefreshRequest {
  refreshToken: string;
}

export interface ProvisionClientAccountRequest {
  email: string;
  fullName: string;
  clientId: UUID; // the clients row this login is scoped to (owned by Part B)
  role: UserRole.CLIENT_PRIMARY | UserRole.CLIENT_DELEGATE;
}

/** Returned to staff after provisioning; the temp password is shown ONCE and delivered
 *  out-of-band by staff — the system has no notification channel to send it (spec 3.1). */
export interface ProvisionClientAccountResponse {
  userId: UUID;
  email: string;
  temporaryPassword: string;
  temporaryPasswordExpiresAt: ISODateString;
}

export interface CreateStaffUserRequest {
  email: string;
  fullName: string;
  role: UserRole.ADMIN | UserRole.MANAGER | UserRole.STAFF;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface TwoFactorSetupResponse {
  /** otpauth:// URI to render as a QR code in the staff portal. */
  otpauthUrl: string;
  secret: string;
}

export interface UserSummary {
  id: UUID;
  email: string;
  fullName: string;
  userType: UserType;
  role: UserRole;
  clientId: UUID | null;
  isActive: boolean;
  twoFactorEnabled: boolean;
  mustChangePassword: boolean;
  createdAt: ISODateString;
}

/** Device-aware session entry for the "log out other sessions" screen (spec 3.3). */
export interface SessionSummary {
  id: UUID;
  createdAt: ISODateString;
  lastUsedAt: ISODateString;
  expiresAt: ISODateString;
  userAgent: string | null;
  ipAddress: string | null;
  current: boolean;
}
