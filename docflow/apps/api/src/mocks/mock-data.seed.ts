import {
  AuthUser,
  Client,
  ClientDocument,
  ClientRole,
  DocumentRequest,
  DocumentRequestStatus,
  DocumentType,
  Engagement,
  EngagementChecklistItem,
  EngagementStatus,
  EngagementType,
  StaffRole,
  StalenessStatus,
  SubmissionSource,
  UserType,
} from '@docflow/shared-types';

/**
 * In-memory stand-ins for Parts A/B/C, seeded with a small realistic CA-practice fixture set.
 * This is temporary scaffolding — every export here is what gets deleted and replaced with real
 * HTTP calls to the real modules at Phase 2 integration (see docs/api-contracts-part-d.md).
 */

function daysFromNow(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString();
}

// ---- Users (stand-in for Part A) -----------------------------------------------------------

export const MOCK_USERS: AuthUser[] = [
  { id: 'usr-admin-1', userType: UserType.STAFF, email: 'partner@zunaca.example', displayName: 'Asha Mehta', staffRole: StaffRole.ADMIN },
  { id: 'usr-manager-1', userType: UserType.STAFF, email: 'manager@zunaca.example', displayName: 'Rohit Kulkarni', staffRole: StaffRole.MANAGER },
  { id: 'usr-staff-1', userType: UserType.STAFF, email: 'staff1@zunaca.example', displayName: 'Priya Nair', staffRole: StaffRole.STAFF },
  { id: 'usr-staff-2', userType: UserType.STAFF, email: 'staff2@zunaca.example', displayName: 'Karan Shah', staffRole: StaffRole.STAFF },
  {
    id: 'usr-client-1',
    userType: UserType.CLIENT,
    email: 'sabjansab@example.com',
    displayName: 'Mahaboob Sabjansab',
    clientRole: ClientRole.PRIMARY,
    clientId: 'client-1',
  },
  {
    id: 'usr-client-2',
    userType: UserType.CLIENT,
    email: 'accounts@zunatextiles.example',
    displayName: 'Zuna Textiles — Accounts',
    clientRole: ClientRole.PRIMARY,
    clientId: 'client-2',
  },
];

/** Fixed test tokens standing in for real JWTs, per Section 8.2 checklist item 10. */
export const MOCK_USERS_BY_TOKEN: Record<string, AuthUser> = {
  'mock-admin-token': MOCK_USERS[0],
  'mock-manager-token': MOCK_USERS[1],
  'mock-staff1-token': MOCK_USERS[2],
  'mock-staff2-token': MOCK_USERS[3],
  'mock-client1-token': MOCK_USERS[4],
  'mock-client2-token': MOCK_USERS[5],
};

// ---- Engagements / checklist (stand-in for Part B) -----------------------------------------

export const MOCK_CLIENTS: Client[] = [
  { id: 'client-1', displayName: 'Mahaboob Sabjansab', kind: 'individual' },
  { id: 'client-2', displayName: 'Zuna Textiles Pvt Ltd', kind: 'company' },
];

export const MOCK_ENGAGEMENT_TYPES: EngagementType[] = [
  { id: 'etype-itr', name: 'ITR Filing' },
  { id: 'etype-gst', name: 'GST Filing' },
  { id: 'etype-audit', name: 'Statutory Audit' },
];

export const MOCK_DOCUMENT_TYPES: DocumentType[] = [
  { id: 'dtype-pan', name: 'PAN Card', validityPeriodMonths: null },
  { id: 'dtype-aadhaar', name: 'Aadhaar', validityPeriodMonths: null },
  { id: 'dtype-bank-stmt', name: 'Bank Statement', validityPeriodMonths: 3 },
  { id: 'dtype-form26as', name: 'Form 26AS', validityPeriodMonths: 1 },
  { id: 'dtype-gstr2a', name: 'GSTR-2A', validityPeriodMonths: 1 },
  { id: 'dtype-moa-aoa', name: 'MoA / AoA', validityPeriodMonths: null },
];

export const MOCK_ENGAGEMENTS: Engagement[] = [
  {
    id: 'eng-1',
    clientId: 'client-1',
    clientName: 'Mahaboob Sabjansab',
    engagementTypeId: 'etype-itr',
    engagementTypeName: 'ITR Filing',
    title: 'ITR Filing AY 2026-27 — Mahaboob Sabjansab',
    assessmentYearOrPeriod: 'AY 2026-27',
    assignedStaffId: 'usr-staff-1',
    assignedStaffName: 'Priya Nair',
    status: EngagementStatus.COLLECTING_DOCUMENTS,
    dueDate: daysFromNow(2),
    createdAt: daysFromNow(-20),
    updatedAt: daysFromNow(-1),
  },
  {
    id: 'eng-2',
    clientId: 'client-2',
    clientName: 'Zuna Textiles Pvt Ltd',
    engagementTypeId: 'etype-gst',
    engagementTypeName: 'GST Filing',
    title: 'GST Filing FY 2025-26 Q1 — Zuna Textiles',
    assessmentYearOrPeriod: 'FY 2025-26 Q1',
    assignedStaffId: 'usr-staff-2',
    assignedStaffName: 'Karan Shah',
    status: EngagementStatus.COLLECTING_DOCUMENTS,
    dueDate: daysFromNow(-1), // overdue on purpose, to exercise the escalation path
    createdAt: daysFromNow(-15),
    updatedAt: daysFromNow(-2),
  },
  {
    id: 'eng-3',
    clientId: 'client-2',
    clientName: 'Zuna Textiles Pvt Ltd',
    engagementTypeId: 'etype-audit',
    engagementTypeName: 'Statutory Audit',
    title: 'Statutory Audit FY 2025-26 — Zuna Textiles',
    assessmentYearOrPeriod: 'FY 2025-26',
    assignedStaffId: 'usr-manager-1',
    assignedStaffName: 'Rohit Kulkarni',
    status: EngagementStatus.UNDER_REVIEW,
    dueDate: daysFromNow(45),
    createdAt: daysFromNow(-40),
    updatedAt: daysFromNow(-3),
  },
];

export const MOCK_CHECKLISTS: Record<string, EngagementChecklistItem[]> = {
  'eng-1': [
    { documentTypeId: 'dtype-pan', documentTypeName: 'PAN Card', isMandatory: true },
    { documentTypeId: 'dtype-aadhaar', documentTypeName: 'Aadhaar', isMandatory: true },
    { documentTypeId: 'dtype-form26as', documentTypeName: 'Form 26AS', isMandatory: true },
    { documentTypeId: 'dtype-bank-stmt', documentTypeName: 'Bank Statement', isMandatory: true },
  ],
  'eng-2': [
    { documentTypeId: 'dtype-gstr2a', documentTypeName: 'GSTR-2A', isMandatory: true },
    { documentTypeId: 'dtype-bank-stmt', documentTypeName: 'Bank Statement', isMandatory: true },
  ],
  'eng-3': [
    { documentTypeId: 'dtype-pan', documentTypeName: 'PAN Card', isMandatory: true },
    { documentTypeId: 'dtype-moa-aoa', documentTypeName: 'MoA / AoA', isMandatory: true },
    { documentTypeId: 'dtype-bank-stmt', documentTypeName: 'Bank Statement', isMandatory: true },
  ],
};

// ---- Document workflow (stand-in for Part C) ------------------------------------------------

export const MOCK_CLIENT_DOCUMENTS: ClientDocument[] = [
  {
    id: 'cdoc-1',
    clientId: 'client-1',
    documentTypeId: 'dtype-pan',
    fileUrl: 'https://storage.example/mock/pan-sabjansab.pdf',
    fileHash: 'hash-pan-1',
    asOfDate: null,
    uploadedAt: daysFromNow(-200),
    uploadedBy: 'usr-client-1',
    stalenessStatus: StalenessStatus.CURRENT,
    isActive: true,
  },
];

export let MOCK_DOCUMENT_REQUESTS: DocumentRequest[] = [
  {
    id: 'dreq-1',
    engagementId: 'eng-1',
    documentTypeId: 'dtype-pan',
    documentTypeName: 'PAN Card',
    clientDocumentId: 'cdoc-1',
    status: DocumentRequestStatus.VERIFIED,
    isMandatory: true,
    requestedAt: daysFromNow(-20),
    receivedAt: daysFromNow(-19),
    verifiedAt: daysFromNow(-18),
    verifiedBy: 'usr-staff-1',
    rejectionReason: null,
    submissionSource: SubmissionSource.CLIENT_UPLOAD,
  },
  {
    id: 'dreq-2',
    engagementId: 'eng-1',
    documentTypeId: 'dtype-aadhaar',
    documentTypeName: 'Aadhaar',
    clientDocumentId: null,
    status: DocumentRequestStatus.PENDING,
    isMandatory: true,
    requestedAt: daysFromNow(-20),
    receivedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    rejectionReason: null,
    submissionSource: null,
  },
  {
    id: 'dreq-3',
    engagementId: 'eng-1',
    documentTypeId: 'dtype-form26as',
    documentTypeName: 'Form 26AS',
    clientDocumentId: null,
    status: DocumentRequestStatus.SUBMITTED,
    isMandatory: true,
    requestedAt: daysFromNow(-20),
    receivedAt: daysFromNow(-1),
    verifiedAt: null,
    verifiedBy: null,
    rejectionReason: null,
    submissionSource: SubmissionSource.CLIENT_UPLOAD,
  },
  {
    id: 'dreq-4',
    engagementId: 'eng-1',
    documentTypeId: 'dtype-bank-stmt',
    documentTypeName: 'Bank Statement',
    clientDocumentId: null,
    status: DocumentRequestStatus.PENDING,
    isMandatory: true,
    requestedAt: daysFromNow(-20),
    receivedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    rejectionReason: null,
    submissionSource: null,
  },
  {
    id: 'dreq-5',
    engagementId: 'eng-2',
    documentTypeId: 'dtype-gstr2a',
    documentTypeName: 'GSTR-2A',
    clientDocumentId: null,
    status: DocumentRequestStatus.PENDING,
    isMandatory: true,
    requestedAt: daysFromNow(-15),
    receivedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    rejectionReason: null,
    submissionSource: null,
  },
  {
    id: 'dreq-6',
    engagementId: 'eng-2',
    documentTypeId: 'dtype-bank-stmt',
    documentTypeName: 'Bank Statement',
    clientDocumentId: null,
    status: DocumentRequestStatus.PENDING,
    isMandatory: true,
    requestedAt: daysFromNow(-15),
    receivedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    rejectionReason: null,
    submissionSource: null,
  },
  {
    id: 'dreq-7',
    engagementId: 'eng-3',
    documentTypeId: 'dtype-moa-aoa',
    documentTypeName: 'MoA / AoA',
    clientDocumentId: null,
    status: DocumentRequestStatus.REJECTED,
    isMandatory: true,
    requestedAt: daysFromNow(-40),
    receivedAt: daysFromNow(-30),
    verifiedAt: null,
    verifiedBy: 'usr-manager-1',
    rejectionReason: 'Scanned copy illegible — please re-upload a clearer scan.',
    submissionSource: SubmissionSource.CLIENT_UPLOAD,
  },
];

export function setMockDocumentRequests(next: DocumentRequest[]) {
  MOCK_DOCUMENT_REQUESTS = next;
}
