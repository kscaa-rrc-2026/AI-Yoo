import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PaginatedResponse,
  UserRole,
  UserSummary,
  UserType,
} from '@docflow/shared-types';
import { UserEntity } from '../entities/user.entity';
import { SessionEntity } from '../entities/session.entity';

/**
 * CRUD + lookups for users. The single writer of the users table (spec 8.1) — other
 * modules read identity through the JWT guard, never by touching this table.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
  ) {}

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.users.findOne({ where: { email } });
  }

  findById(id: string): Promise<UserEntity | null> {
    return this.users.findOne({ where: { id } });
  }

  findActiveById(id: string): Promise<UserEntity | null> {
    return this.users.findOne({ where: { id, isActive: true } });
  }

  async isSessionActive(sessionId: string, userId: string): Promise<boolean> {
    const session = await this.sessions.findOne({
      where: { id: sessionId, userId },
    });
    return (
      !!session && !session.revokedAt && session.expiresAt.getTime() > Date.now()
    );
  }

  async assertEmailAvailable(email: string): Promise<void> {
    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }
  }

  create(entity: Partial<UserEntity>): Promise<UserEntity> {
    return this.users.save(this.users.create(entity));
  }

  save(entity: UserEntity): Promise<UserEntity> {
    return this.users.save(entity);
  }

  async getOrThrow(id: string): Promise<UserEntity> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async setActive(id: string, active: boolean): Promise<void> {
    await this.users.update({ id }, { isActive: active });
  }

  async list(params: {
    page: number;
    pageSize: number;
    userType?: UserType;
    clientId?: string;
  }): Promise<PaginatedResponse<UserSummary>> {
    const where: Record<string, unknown> = {};
    if (params.userType) where.userType = params.userType;
    if (params.clientId) where.clientId = params.clientId;

    const [rows, total] = await this.users.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    });

    return {
      data: rows.map(UsersService.toSummary),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  static toSummary(user: UserEntity): UserSummary {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      userType: user.userType,
      role: user.role,
      clientId: user.clientId,
      isActive: user.isActive,
      twoFactorEnabled: user.twoFactorEnabled,
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt.toISOString(),
    };
  }

  static isStaffRole(role: UserRole): boolean {
    return (
      role === UserRole.ADMIN ||
      role === UserRole.MANAGER ||
      role === UserRole.STAFF
    );
  }
}
