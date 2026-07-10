import { Injectable } from '@nestjs/common';
import { AuthUser, Engagement, EngagementChecklistItem, StaffRole, UserType } from '@docflow/shared-types';
import { MOCK_CHECKLISTS, MOCK_ENGAGEMENTS } from './mock-data.seed';

/**
 * Stand-in for Part B (Engagement & Checklist Engine). Real module owns clients,
 * engagement_types, engagements, document_types, engagement_checklists in Postgres;
 * this returns the same shapes from the in-memory seed so Part D can be built and
 * demoed without waiting on Part B (Section 8.2 checklist item 10).
 */
@Injectable()
export class MockEngagementsService {
  listEngagementsVisibleTo(user: AuthUser): Engagement[] {
    if (user.userType === UserType.CLIENT) {
      return MOCK_ENGAGEMENTS.filter((e) => e.clientId === user.clientId);
    }
    if (user.staffRole === StaffRole.ADMIN || user.staffRole === StaffRole.MANAGER) {
      return MOCK_ENGAGEMENTS;
    }
    return MOCK_ENGAGEMENTS.filter((e) => e.assignedStaffId === user.id);
  }

  getAllEngagements(): Engagement[] {
    return MOCK_ENGAGEMENTS;
  }

  getEngagementById(id: string): Engagement | undefined {
    return MOCK_ENGAGEMENTS.find((e) => e.id === id);
  }

  getChecklist(engagementId: string): EngagementChecklistItem[] {
    return MOCK_CHECKLISTS[engagementId] ?? [];
  }
}
