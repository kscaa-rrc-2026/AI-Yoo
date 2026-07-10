import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DocumentRequestStatus, NotificationType } from '@docflow/shared-types';
import { DEADLINE_REMINDER_QUEUE } from '../../../config/bullmq.config';
import { MockDocumentsService } from '../../../mocks/mock-documents.service';
import { MockEngagementsService } from '../../../mocks/mock-engagements.service';
import { MOCK_USERS } from '../../../mocks/mock-data.seed';
import { NotificationsService } from '../notifications.service';

const REMINDER_MILESTONES_DAYS = [7, 3, 1];

/**
 * Runs the escalating deadline-reminder cadence from Section 4.4: fires at 7/3/1 days
 * before an engagement's due_date, then daily once overdue, one notification row per
 * pending document_request per occurrence. Async job (BullMQ), never inline with a request
 * (Section 1.1 — "must run asynchronously, not block the request that triggered them").
 */
@Processor(DEADLINE_REMINDER_QUEUE)
export class DeadlineReminderProcessor extends WorkerHost {
  private readonly logger = new Logger(DeadlineReminderProcessor.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly engagements: MockEngagementsService,
    private readonly documents: MockDocumentsService,
  ) {
    super();
  }

  async process(_job: Job): Promise<{ created: number }> {
    let created = 0;
    const now = new Date();

    for (const engagement of this.engagements.getAllEngagements()) {
      const dueDate = new Date(engagement.dueDate);
      const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      const isMilestone = REMINDER_MILESTONES_DAYS.includes(daysUntilDue);
      const isOverdue = daysUntilDue <= 0;
      if (!isMilestone && !isOverdue) continue;

      const pendingRequests = this.documents
        .listForEngagement(engagement.id)
        .filter((r) => r.status === DocumentRequestStatus.PENDING || r.status === DocumentRequestStatus.SUBMITTED);
      if (pendingRequests.length === 0) continue;

      const recipientUserId = MOCK_USERS.find((u) => u.clientId === engagement.clientId)?.id;
      if (!recipientUserId) continue;

      const type = isOverdue ? NotificationType.OVERDUE_ESCALATION : NotificationType.DEADLINE_REMINDER;

      for (const request of pendingRequests) {
        const alreadyFiredToday = await this.notifications.existsForDocumentRequestToday(request.id, type);
        if (alreadyFiredToday) continue;

        const title = isOverdue
          ? `Overdue: ${request.documentTypeName} for ${engagement.title}`
          : `${request.documentTypeName} due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`;
        const body = isOverdue
          ? `${Math.abs(daysUntilDue)} day${Math.abs(daysUntilDue) === 1 ? '' : 's'} past due for ${engagement.title}.`
          : `Please upload ${request.documentTypeName} for your ${engagement.title} — due ${dueDate.toDateString()}.`;

        await this.notifications.create({
          recipientUserId,
          type,
          title,
          body,
          relatedEngagementId: engagement.id,
          relatedDocumentRequestId: request.id,
        });
        created += 1;
      }
    }

    this.logger.log(`Deadline reminder run complete — ${created} notification(s) created`);
    return { created };
  }
}
