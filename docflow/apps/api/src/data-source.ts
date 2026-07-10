import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadConfig } from './config/configuration';
import { UserEntity } from './modules/auth/entities/user.entity';
import { SessionEntity } from './modules/auth/entities/session.entity';
import { AdminAuditLogEntity } from './modules/auth/entities/admin-audit-log.entity';
import { InitAuth1720000000000 } from './migrations/1720000000000-InitAuth';
import { InitDomain1730000000000 } from './migrations/1730000000000-InitDomain';

const config = loadConfig();

/**
 * Shared TypeORM DataSource for both the app and the migration CLI.
 * synchronize is OFF — schema changes go through migrations only (spec: never orphan).
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: config.db.host,
  port: config.db.port,
  username: config.db.user,
  password: config.db.password,
  database: config.db.name,
  synchronize: false,
  logging: config.nodeEnv === 'development' ? ['error', 'warn'] : ['error'],
  entities: [UserEntity, SessionEntity, AdminAuditLogEntity],
  migrations: [InitAuth1720000000000, InitDomain1730000000000],
});
