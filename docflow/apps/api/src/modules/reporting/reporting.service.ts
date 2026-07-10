import { Injectable } from '@nestjs/common';
import {
  BottleneckReportRow,
  ClientResponsivenessRow,
  CompletionRateByEngagementTypeRow,
  DocumentRequestStatus,
  OverdueItemRow,
  PendingClientNotificationsRow,
  StaffWorkloadRow,
} from '@docflow/shared-types';
import { MockEngagementsService } from '../../mocks/mock-engagements.service';
import { MockDocumentsService } from '../../mocks/mock-documents.service';
import { MOCK_CLIENTS, MOCK_ENGAGEMENT_TYPES, MOCK_USERS } from '../../mocks/mock-data.seed';
import { NotificationsService } from '../notifications/notifications.service';

const OPEN_STATUSES = new Set([
  DocumentRequestStatus.PENDING,
  DocumentRequestStatus.SUBMITTED,
  DocumentRequestStatus.REJECTED,
]);

/** Section 5.3 — the five staff reports, plus the 5.1 "Pending client notifications" panel. */
@Injectable()
export class ReportingService {
  constructor(
    private readonly engagements: MockEngagementsService,
    private readonly documents: MockDocumentsService,
    private readonly notifications: NotificationsService,
  ) {}

  completionRateByEngagementType(): CompletionRateByEngagementTypeRow[] {
    return MOCK_ENGAGEMENT_TYPES.map((etype) => {
      const engagementsOfType = this.engagements.getAllEngagements().filter((e) => e.engagementTypeId === etype.id);
      const percentages = engagementsOfType.map((e) => {
        const requests = this.documents.listForEngagement(e.id).filter((r) => r.isMandatory);
        if (requests.length === 0) return 0;
        const verified = requests.filter((r) => r.status === DocumentRequestStatus.VERIFIED).length;
        return (verified / requests.length) * 100;
      });
      const average = percentages.length ? percentages.reduce((a, b) => a + b, 0) / percentages.length : 0;
      return {
        engagementTypeId: etype.id,
        engagementTypeName: etype.name,
        activeEngagementCount: engagementsOfType.length,
        averageCompletionPercent: Math.round(average),
      };
    });
  }

  bottleneckReport(): BottleneckReportRow[] {
    const lastPendingCounts = new Map<string, number>();
    const currentlyPendingCounts = new Map<string, number>();
    const nameById = new Map<string, string>();

    for (const engagement of this.engagements.getAllEngagements()) {
      const requests = this.documents.listForEngagement(engagement.id);
      const outstanding = requests.filter(
        (r) => r.isMandatory && r.status !== DocumentRequestStatus.VERIFIED && r.status !== DocumentRequestStatus.WAIVED,
      );
      for (const r of outstanding) {
        nameById.set(r.documentTypeId, r.documentTypeName);
        currentlyPendingCounts.set(r.documentTypeId, (currentlyPendingCounts.get(r.documentTypeId) ?? 0) + 1);
      }
      if (outstanding.length === 1) {
        const only = outstanding[0];
        lastPendingCounts.set(only.documentTypeId, (lastPendingCounts.get(only.documentTypeId) ?? 0) + 1);
      }
    }

    return Array.from(nameById.entries())
      .map(([documentTypeId, documentTypeName]) => ({
        documentTypeId,
        documentTypeName,
        timesLastPending: lastPendingCounts.get(documentTypeId) ?? 0,
        currentlyPendingCount: currentlyPendingCounts.get(documentTypeId) ?? 0,
      }))
      .sort((a, b) => b.timesLastPending - a.timesLastPending);
  }

  overdueItems(): OverdueItemRow[] {
    const now = new Date();
    const rows: OverdueItemRow[] = [];

    for (const engagement of this.engagements.getAllEngagements()) {
      const dueDate = new Date(engagement.dueDate);
      if (dueDate >= now) continue;
      const daysOverdue = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

      for (const request of this.documents.listForEngagement(engagement.id)) {
        if (!OPEN_STATUSES.has(request.status)) continue;
        rows.push({
          documentRequestId: request.id,
          engagementId: engagement.id,
          engagementTitle: engagement.title,
          clientName: engagement.clientName,
          documentTypeName: request.documentTypeName,
          dueDate: engagement.dueDate,
          daysOverdue,
          assignedStaffId: engagement.assignedStaffId,
          assignedStaffName: engagement.assignedStaffName,
        });
      }
    }
    return rows.sort((a, b) => b.daysOverdue - a.daysOverdue);
  }

  staffWorkload(): StaffWorkloadRow[] {
    const staffUsers = MOCK_USERS.filter((u) => u.staffRole);
    const now = new Date();

    return staffUsers.map((staff) => {
      const theirEngagements = this.engagements.getAllEngagements().filter((e) => e.assignedStaffId === staff.id);
      let open = 0;
      let overdue = 0;
      for (const engagement of theirEngagements) {
        const isOverdue = new Date(engagement.dueDate) < now;
        for (const request of this.documents.listForEngagement(engagement.id)) {
          if (!OPEN_STATUSES.has(request.status)) continue;
          open += 1;
          if (isOverdue) overdue += 1;
        }
      }
      return {
        staffId: staff.id,
        staffName: staff.displayName,
        openDocumentRequestCount: open,
        overdueDocumentRequestCount: overdue,
        activeEngagementCount: theirEngagements.length,
      };
    });
  }

  clientResponsiveness(): ClientResponsivenessRow[] {
    return MOCK_CLIENTS.map((client) => {
      const requests = this.documents.listForClient(client.id).filter((r) => r.receivedAt);
      const days = requests.map(
        (r) => (new Date(r.receivedAt!).getTime() - new Date(r.requestedAt).getTime()) / (1000 * 60 * 60 * 24),
      );
      return {
        clientId: client.id,
        clientName: client.displayName,
        averageDaysToSubmit: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
        sampledRequestCount: days.length,
      };
    });
  }

  /**
   * Section 5.1 — the load-bearing safety net: because v1 has no external notification
   * channel (Section 4.4), this is how staff learn a client isn't checking the portal.
   */
  async pendingClientNotificationsPanel(staleDays: number): Promise<PendingClientNotificationsRow[]> {
    const now = new Date();
    const rows: PendingClientNotificationsRow[] = [];

    for (const client of MOCK_CLIENTS) {
      const overdueCount = this.documents
        .listForClient(client.id)
        .filter((r) => OPEN_STATUSES.has(r.status))
        .filter((r) => {
          const engagement = this.engagements.getAllEngagements().find((e) => e.id === r.engagementId);
          return engagement && new Date(engagement.dueDate) < now;
        }).length;
      if (overdueCount === 0) continue;

      const primaryContact = MOCK_USERS.find((u) => u.clientId === client.id);
      const lastRead = primaryContact ? await this.notifications.lastReadAt(primaryContact.id) : null;
      const daysSinceLastRead = lastRead ? Math.floor((now.getTime() - lastRead.getTime()) / (1000 * 60 * 60 * 24)) : null;

      if (daysSinceLastRead === null || daysSinceLastRead >= staleDays) {
        rows.push({
          clientId: client.id,
          clientName: client.displayName,
          overdueDocumentCount: overdueCount,
          lastNotificationReadAt: lastRead ? lastRead.toISOString() : null,
          daysSinceLastRead,
        });
      }
    }

    return rows.sort((a, b) => (b.daysSinceLastRead ?? Infinity) - (a.daysSinceLastRead ?? Infinity));
  }
}
