import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { NotificationType } from '@docflow/shared-types';

/**
 * The one table Part D owns end-to-end (Section 2.1 / 4.4). Append-create, in-place update
 * only for is_read/read_at — nothing here is ever hard-deleted.
 */
@Entity('notifications')
export class NotificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  recipientUserId: string;

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column('text')
  title: string;

  @Column('text')
  body: string;

  @Column('uuid', { nullable: true })
  relatedEngagementId: string | null;

  @Column('uuid', { nullable: true })
  relatedDocumentRequestId: string | null;

  @Index()
  @Column('boolean', { default: false })
  isRead: boolean;

  @Column('timestamptz', { nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
