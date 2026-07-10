import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationType, PaginatedResponse } from '@docflow/shared-types';

export interface CreateNotificationInput {
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedEngagementId?: string | null;
  relatedDocumentRequestId?: string | null;
}

export interface NotificationRow {
  id: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedEngagementId: string | null;
  relatedDocumentRequestId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

/**
 * Part D — in-app notifications (spec 4.4). The only write path is create(); everything
 * else is read/read-state. No external delivery — a row either exists or it doesn't.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly dataSource: DataSource) {}

  async create(input: CreateNotificationInput): Promise<NotificationRow> {
    const rows = await this.dataSource.query(
      `INSERT INTO notifications
        (recipient_user_id, type, title, body, related_engagement_id, related_document_request_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        input.recipientUserId, input.type, input.title, input.body,
        input.relatedEngagementId ?? null, input.relatedDocumentRequestId ?? null,
      ],
    );
    return mapNotification(rows[0]);
  }

  async listForUser(userId: string, page = 1, pageSize = 20): Promise<PaginatedResponse<NotificationRow>> {
    const [rows, countRows] = await Promise.all([
      this.dataSource.query(
        `SELECT * FROM notifications WHERE recipient_user_id = $1
         ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [userId, pageSize, (page - 1) * pageSize],
      ),
      this.dataSource.query(`SELECT count(*)::int AS c FROM notifications WHERE recipient_user_id = $1`, [userId]),
    ]);
    return { data: rows.map(mapNotification), total: countRows[0].c, page, pageSize };
  }

  async unreadCount(userId: string): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT count(*)::int AS c FROM notifications WHERE recipient_user_id = $1 AND is_read = false`,
      [userId],
    );
    return rows[0].c;
  }

  async markRead(id: string, userId: string): Promise<void> {
    const rows = await this.dataSource.query(`SELECT recipient_user_id, is_read FROM notifications WHERE id = $1`, [id]);
    if (!rows[0] || rows[0].recipient_user_id !== userId) {
      throw new ForbiddenException('Notification not found for this user');
    }
    if (rows[0].is_read) return;
    await this.dataSource.query(`UPDATE notifications SET is_read = true, read_at = now() WHERE id = $1`, [id]);
  }

  async markAllRead(userId: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE notifications SET is_read = true, read_at = now() WHERE recipient_user_id = $1 AND is_read = false`,
      [userId],
    );
  }

  async lastReadAt(userId: string): Promise<Date | null> {
    const rows = await this.dataSource.query(
      `SELECT max(read_at) AS last FROM notifications WHERE recipient_user_id = $1 AND is_read = true`,
      [userId],
    );
    return rows[0]?.last ?? null;
  }

  async existsForDocumentRequestToday(documentRequestId: string, type: NotificationType): Promise<boolean> {
    const rows = await this.dataSource.query(
      `SELECT count(*)::int AS c FROM notifications
       WHERE related_document_request_id = $1 AND type = $2 AND created_at >= date_trunc('day', now())`,
      [documentRequestId, type],
    );
    return rows[0].c > 0;
  }
}

function mapNotification(r: Record<string, unknown>): NotificationRow {
  return {
    id: r.id as string,
    recipientUserId: r.recipient_user_id as string,
    type: r.type as NotificationType,
    title: r.title as string,
    body: r.body as string,
    relatedEngagementId: (r.related_engagement_id as string) ?? null,
    relatedDocumentRequestId: (r.related_document_request_id as string) ?? null,
    isRead: r.is_read as boolean,
    readAt: r.read_at ? (r.read_at as Date).toISOString() : null,
    createdAt: (r.created_at as Date).toISOString(),
  };
}
