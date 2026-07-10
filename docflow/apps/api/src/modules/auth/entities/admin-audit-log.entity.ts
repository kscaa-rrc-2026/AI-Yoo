import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AdminAuditAction } from '@docflow/shared-types';

/**
 * admin_audit_log — role changes, permission grants, password resets, account
 * lifecycle events (spec 3.3). Separate from document_status_history (Part C).
 * Append-only: written at the service layer, never edited or deleted.
 */
@Entity('admin_audit_log')
export class AdminAuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'enum', enum: AdminAuditAction })
  action!: AdminAuditAction;

  /** Who performed the action. NULL for system-initiated events (e.g. seed). */
  @Index()
  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId!: string | null;

  /** The user the action targeted (e.g. the client whose password was reset). */
  @Index()
  @Column({ name: 'target_user_id', type: 'uuid', nullable: true })
  targetUserId!: string | null;

  /** Free-form structured context (old/new role, reason, etc.). */
  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  metadata!: Record<string, unknown>;

  @Column({ name: 'ip_address', type: 'text', nullable: true })
  ipAddress!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
