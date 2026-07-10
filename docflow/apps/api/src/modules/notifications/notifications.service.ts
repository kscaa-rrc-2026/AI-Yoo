import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CreateNotificationInput,
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  Notification,
  PaginatedResponse,
} from '@docflow/shared-types';
import { NotificationEntity } from './notification.entity';

function toNotification(entity: NotificationEntity): Notification {
  return {
    id: entity.id,
    recipientUserId: entity.recipientUserId,
    type: entity.type,
    title: entity.title,
    body: entity.body,
    relatedEngagementId: entity.relatedEngagementId,
    relatedDocumentRequestId: entity.relatedDocumentRequestId,
    isRead: entity.isRead,
    readAt: entity.readAt ? entity.readAt.toISOString() : null,
    createdAt: entity.createdAt.toISOString(),
  };
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly repo: Repository<NotificationEntity>,
  ) {}

  /**
   * The only write path into the notifications table. Every trigger in Section 4.4 —
   * listeners on document/engagement events, and the deadline-reminder job — funnels here.
   * There is deliberately no "send" step: the row existing IS the notification (Section 4.4).
   */
  async create(input: CreateNotificationInput): Promise<Notification> {
    const entity = this.repo.create({
      recipientUserId: input.recipientUserId,
      type: input.type,
      title: input.title,
      body: input.body,
      relatedEngagementId: input.relatedEngagementId ?? null,
      relatedDocumentRequestId: input.relatedDocumentRequestId ?? null,
      isRead: false,
      readAt: null,
    });
    const saved = await this.repo.save(entity);
    return toNotification(saved);
  }

  async listForUser(
    userId: string,
    page = DEFAULT_PAGE,
    pageSize = DEFAULT_PAGE_SIZE,
  ): Promise<PaginatedResponse<Notification>> {
    const [rows, total] = await this.repo.findAndCount({
      where: { recipientUserId: userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { data: rows.map(toNotification), total, page, pageSize };
  }

  async unreadCount(userId: string): Promise<number> {
    return this.repo.count({ where: { recipientUserId: userId, isRead: false } });
  }

  async markRead(id: string, userId: string): Promise<void> {
    const entity = await this.repo.findOneBy({ id });
    if (!entity || entity.recipientUserId !== userId) {
      // Reading someone else's notification is not just a 404 — it's a cross-tenant read,
      // so this is deliberately a 403 rather than silently no-op-ing.
      throw new ForbiddenException('Not your notification');
    }
    if (entity.isRead) return;
    entity.isRead = true;
    entity.readAt = new Date();
    await this.repo.save(entity);
  }

  async markAllRead(userId: string): Promise<void> {
    await this.repo.update({ recipientUserId: userId, isRead: false }, { isRead: true, readAt: new Date() });
  }

  /** Most recent time this user opened any notification — drives the staff safety-net panel (5.1). */
  async lastReadAt(userId: string): Promise<Date | null> {
    const latest = await this.repo.findOne({
      where: { recipientUserId: userId, isRead: true },
      order: { readAt: 'DESC' },
    });
    return latest?.readAt ?? null;
  }

  /** Used by the deadline-reminder job to avoid re-firing the same milestone twice in a day. */
  async existsForDocumentRequestToday(documentRequestId: string, type: string): Promise<boolean> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const count = await this.repo
      .createQueryBuilder('n')
      .where('n.relatedDocumentRequestId = :id', { id: documentRequestId })
      .andWhere('n.type = :type', { type })
      .andWhere('n.createdAt >= :startOfDay', { startOfDay })
      .getCount();
    return count > 0;
  }
}
