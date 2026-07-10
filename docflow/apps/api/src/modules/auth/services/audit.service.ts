import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminAuditAction } from '@docflow/shared-types';
import { AdminAuditLogEntity } from '../entities/admin-audit-log.entity';

export interface AuditParams {
  action: AdminAuditAction;
  actorUserId?: string | null;
  targetUserId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

/** Append-only writer for admin_audit_log (spec 3.3). Never updates or deletes. */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AdminAuditLogEntity)
    private readonly repo: Repository<AdminAuditLogEntity>,
  ) {}

  async record(params: AuditParams): Promise<void> {
    const entry = this.repo.create({
      action: params.action,
      actorUserId: params.actorUserId ?? null,
      targetUserId: params.targetUserId ?? null,
      metadata: params.metadata ?? {},
      ipAddress: params.ipAddress ?? null,
    });
    await this.repo.save(entry);
  }
}
