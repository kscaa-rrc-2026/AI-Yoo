import { DocumentRequestStatus } from './domain';

export class UploadDocumentDto {
  asOfDate?: string;
}

export class ReviewDocumentDto {
  status!: Extract<DocumentRequestStatus, 'verified' | 'rejected'>;
  rejectionReason?: string;
}

export class ReuseDocumentDto {
  clientDocumentId!: string;
  overrideStale?: boolean;
  overrideReason?: string;
}
