import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserRole, UserType } from '@docflow/shared-types';
import { SessionEntity } from './session.entity';

/**
 * users — both internal staff and client-portal users, split by user_type (spec 2.1, 3.1).
 * OWNED BY PART A. Other modules reference user ids for actor identity but never write here.
 */
@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'citext' })
  email!: string;

  @Column({ name: 'full_name', type: 'text' })
  fullName!: string;

  @Column({ name: 'password_hash', type: 'text' })
  passwordHash!: string;

  @Column({ name: 'user_type', type: 'enum', enum: UserType })
  userType!: UserType;

  @Column({ type: 'enum', enum: UserRole })
  role!: UserRole;

  /**
   * For client users: the clients row (owned by Part B) this login is scoped to.
   * NULL for staff. Enforced at the query layer for every client request (spec 3.3).
   * No cross-module FK — Part B owns `clients`; integrity is checked in the service layer.
   */
  @Index()
  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId!: string | null;

  /** For CLIENT_DELEGATE: the single engagement they have upload-only access to (spec 3.2). */
  @Column({ name: 'delegate_engagement_id', type: 'uuid', nullable: true })
  delegateEngagementId!: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  // ---- 2FA (staff only, mandatory — spec 3.1) ----
  @Column({ name: 'totp_secret', type: 'text', nullable: true })
  totpSecret!: string | null;

  @Column({ name: 'two_factor_enabled', type: 'boolean', default: false })
  twoFactorEnabled!: boolean;

  // ---- Temporary-password lifecycle (spec 3.1, 3.3) ----
  @Column({ name: 'must_change_password', type: 'boolean', default: false })
  mustChangePassword!: boolean;

  /** Single-use temp password expiry; after this, staff must re-issue (spec 3.3). */
  @Column({ name: 'temp_password_expires_at', type: 'timestamptz', nullable: true })
  tempPasswordExpiresAt!: Date | null;

  // ---- Lockout (spec 3.3) ----
  @Column({ name: 'failed_login_attempts', type: 'int', default: 0 })
  failedLoginAttempts!: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => SessionEntity, (session) => session.user)
  sessions!: SessionEntity[];
}
