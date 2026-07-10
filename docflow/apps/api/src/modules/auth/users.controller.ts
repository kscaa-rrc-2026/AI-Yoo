import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AdminAuditAction,
  AuthenticatedUser,
  PaginatedResponse,
  Permission,
  ProvisionClientAccountResponse,
  UserRole,
  UserSummary,
  UserType,
} from '@docflow/shared-types';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AuthService } from './services/auth.service';
import { UsersService } from './services/users.service';
import { AuditService } from './services/audit.service';
import {
  ChangeRoleDto,
  CreateStaffUserDto,
  ListUsersQueryDto,
  ProvisionClientAccountDto,
} from './dto/auth.dto';

/**
 * Administrative user-management endpoints (spec 3.1, 3.2). Guarded by permissions,
 * not raw roles, so the RBAC matrix stays the single source of truth.
 */
@Controller('users')
@UseGuards(PermissionsGuard)
export class UsersController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  @Post('staff')
  @RequirePermissions(Permission.USER_MANAGE)
  createStaff(
    @Body() dto: CreateStaffUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProvisionClientAccountResponse> {
    return this.auth.createStaffUser(dto, actor);
  }

  @Post('clients')
  @RequirePermissions(Permission.CLIENT_ACCOUNT_PROVISION)
  provisionClient(
    @Body() dto: ProvisionClientAccountDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProvisionClientAccountResponse> {
    return this.auth.provisionClientAccount(dto, actor);
  }

  @Get()
  @RequirePermissions(Permission.USER_MANAGE)
  list(
    @Query() query: ListUsersQueryDto,
  ): Promise<PaginatedResponse<UserSummary>> {
    return this.users.list({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 25,
      userType: query.userType,
      clientId: query.clientId,
    });
  }

  @Post(':id/reset-password')
  @RequirePermissions(Permission.USER_MANAGE)
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProvisionClientAccountResponse> {
    return this.auth.resetPasswordByStaff(id, actor);
  }

  @Post(':id/deactivate')
  @RequirePermissions(Permission.USER_MANAGE)
  @HttpCode(204)
  async deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.users.setActive(id, false);
    await this.audit.record({
      action: AdminAuditAction.USER_DEACTIVATED,
      actorUserId: actor.id,
      targetUserId: id,
    });
  }

  @Post(':id/reactivate')
  @RequirePermissions(Permission.USER_MANAGE)
  @HttpCode(204)
  async reactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.users.setActive(id, true);
    await this.audit.record({
      action: AdminAuditAction.USER_REACTIVATED,
      actorUserId: actor.id,
      targetUserId: id,
    });
  }

  @Post(':id/role')
  @RequirePermissions(Permission.USER_MANAGE)
  @HttpCode(204)
  async changeRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    const user = await this.users.getOrThrow(id);
    if (user.userType !== UserType.STAFF) {
      // Client roles are set at provisioning; only staff roles are re-assignable here.
      throw new BadRequestException(
        'Only staff roles can be changed via this endpoint',
      );
    }
    const previous = user.role;
    user.role = dto.role as UserRole;
    await this.users.save(user);
    await this.audit.record({
      action: AdminAuditAction.ROLE_CHANGED,
      actorUserId: actor.id,
      targetUserId: id,
      metadata: { from: previous, to: dto.role },
    });
  }
}
