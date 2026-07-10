import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationType } from '@docflow/shared-types';
import { NotificationsService } from './notifications.service';

const MILESTONE_DAYS = [7, 3, 1];
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Escalating deadline-reminder cadence (spec 4.4): 7/3/1 days before due, then daily
 * once overdue. The production design runs this on a BullMQ schedule; here it's an
 * on-demand service (invoked by the admin endpoint / a cron) so the tool needs no Redis.
 * Dedupe ensures at most one notification per (request, type) per day.
 */
@Injectable()
export class DeadlineReminderService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  async run(now = new Date()): Promise<{ created: number }> {
    const engagements = await this.dataSource.query(
      `SELECT id, client_id, name, due_date FROM engagements
       WHERE due_date IS NOT NULL AND status <> 'completed'`,
    );

    let created = 0;
    for (const eng of engagements) {
      const daysUntilDue = Math.ceil((new Date(eng.due_date).getTime() - now.getTime()) / MS_PER_DAY);
      const isMilestone = MILESTONE_DAYS.includes(daysUntilDue);
      const isOverdue = daysUntilDue <= 0;
      if (!isMilestone && !isOverdue) continue;

      const contact = await this.primaryContactUserId(eng.client_id);
      if (!contact) continue;

      const requests = await this.dataSource.query(
        `SELECT dr.id, dt.name AS document_type_name
         FROM document_requests dr JOIN document_types dt ON dt.id = dr.document_type_id
         WHERE dr.engagement_id = $1 AND dr.status IN ('pending','rejected')`,
        [eng.id],
      );
      if (requests.length === 0) continue;

      const type = isOverdue ? NotificationType.OVERDUE_ESCALATION : NotificationType.DEADLINE_REMINDER;
      for (const req of requests) {
        if (await this.notifications.existsForDocumentRequestToday(req.id, type)) continue;
        await this.notifications.create({
          recipientUserId: contact,
          type,
          title: isOverdue ? 'Document overdue' : 'Document due soon',
          body: isOverdue
            ? `${req.document_type_name} for "${eng.name}" is overdue. Please upload it as soon as possible.`
            : `${req.document_type_name} for "${eng.name}" is due in ${daysUntilDue} day(s).`,
          relatedEngagementId: eng.id,
          relatedDocumentRequestId: req.id,
        });
        created += 1;
      }
    }
    return { created };
  }

  private async primaryContactUserId(clientId: string): Promise<string | null> {
    const rows = await this.dataSource.query(
      `SELECT id FROM users WHERE client_id = $1 AND role = 'client_primary' AND is_active = true
       ORDER BY created_at ASC LIMIT 1`,
      [clientId],
    );
    return rows[0]?.id ?? null;
  }
}
