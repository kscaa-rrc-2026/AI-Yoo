import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { UserRole, UserType } from '@docflow/shared-types';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password!: string;

  /** Staff must supply their TOTP code; clients omit it (spec 3.1). */
  @IsOptional()
  @IsString()
  @Length(6, 6)
  totpCode?: string;
}

export class RefreshDto {
  @IsString()
  @MinLength(10)
  refreshToken!: string;
}

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  newPassword!: string;
}

export class CreateStaffUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fullName!: string;

  @IsIn([UserRole.ADMIN, UserRole.MANAGER, UserRole.STAFF])
  role!: UserRole.ADMIN | UserRole.MANAGER | UserRole.STAFF;
}

export class ProvisionClientAccountDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fullName!: string;

  @IsUUID()
  clientId!: string;

  @IsIn([UserRole.CLIENT_PRIMARY, UserRole.CLIENT_DELEGATE])
  role!: UserRole.CLIENT_PRIMARY | UserRole.CLIENT_DELEGATE;

  /** Required only for CLIENT_DELEGATE — the one engagement they may upload to (spec 3.2). */
  @IsOptional()
  @IsUUID()
  delegateEngagementId?: string;
}

export class VerifyTwoFactorDto {
  @IsString()
  @Length(6, 6)
  totpCode!: string;
}

export class ChangeRoleDto {
  @IsIn([UserRole.ADMIN, UserRole.MANAGER, UserRole.STAFF])
  role!: UserRole.ADMIN | UserRole.MANAGER | UserRole.STAFF;
}

export class ListUsersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 25;

  @IsOptional()
  @IsEnum(UserType)
  userType?: UserType;

  @IsOptional()
  @IsUUID()
  clientId?: string;
}
