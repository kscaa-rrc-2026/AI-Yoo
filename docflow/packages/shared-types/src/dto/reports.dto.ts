// Section 5.3 report shapes. Computed by Part D's reporting module.

export interface CompletionRateByEngagementTypeRow {
  engagementTypeId: string;
  engagementTypeName: string;
  activeEngagementCount: number;
  averageCompletionPercent: number; // verified / total mandatory, averaged across engagements
}

export interface BottleneckReportRow {
  documentTypeId: string;
  documentTypeName: string;
  timesLastPending: number; // count of engagements where this was the last outstanding item
  currentlyPendingCount: number;
}

export interface OverdueItemRow {
  documentRequestId: string;
  engagementId: string;
  engagementTitle: string;
  clientName: string;
  documentTypeName: string;
  dueDate: string;
  daysOverdue: number;
  assignedStaffId: string;
  assignedStaffName: string;
}

export interface StaffWorkloadRow {
  staffId: string;
  staffName: string;
  openDocumentRequestCount: number;
  overdueDocumentRequestCount: number;
  activeEngagementCount: number;
}

export interface ClientResponsivenessRow {
  clientId: string;
  clientName: string;
  averageDaysToSubmit: number | null; // null if no submissions yet
  sampledRequestCount: number;
}
