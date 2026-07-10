import { IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class UploadDocumentDto {
  @IsOptional() @IsISO8601()
  asOfDate?: string;
}

export class ReviewDocumentDto {
  @IsIn(['verified', 'rejected'])
  status!: 'verified' | 'rejected';

  @IsOptional() @IsString() @MinLength(1)
  rejectionReason?: string;
}

export class ReuseDocumentDto {
  @IsUUID()
  clientDocumentId!: string;

  @IsOptional() @IsBoolean()
  overrideStale?: boolean;

  @IsOptional() @IsString() @MinLength(1)
  overrideReason?: string;
}
