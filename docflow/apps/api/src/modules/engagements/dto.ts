import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateClientDto {
  @IsString() @MinLength(1) @MaxLength(300)
  legalName!: string;

  @IsString() @MinLength(1) @MaxLength(300)
  displayName!: string;

  @IsEmail()
  primaryEmail!: string;
}

export class UpdateClientDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(300)
  legalName?: string;

  @IsOptional() @IsString() @MinLength(1) @MaxLength(300)
  displayName?: string;

  @IsOptional() @IsEmail()
  primaryEmail?: string;

  @IsOptional() @IsBoolean()
  active?: boolean;
}

export class CreateEngagementDto {
  @IsUUID()
  clientId!: string;

  @IsUUID()
  engagementTypeId!: string;

  @IsUUID()
  templateId!: string;

  @IsString() @MinLength(1) @MaxLength(300)
  name!: string;

  @IsOptional() @IsISO8601()
  dueDate?: string;
}

export class SetDispositionDto {
  @IsIn(['waived', 'not_applicable'])
  disposition!: 'waived' | 'not_applicable';

  @IsString() @MinLength(1) @MaxLength(1000)
  reason!: string;
}
