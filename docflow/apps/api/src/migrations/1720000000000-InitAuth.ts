import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Part A schema: users, sessions, admin_audit_log.
 * Uses citext for case-insensitive unique emails and pgcrypto for gen_random_uuid().
 */
export class InitAuth1720000000000 implements MigrationInterface {
  name = 'InitAuth1720000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "citext"`);

    await queryRunner.query(`
      CREATE TYPE "user_type_enum" AS ENUM ('staff', 'client')
    `);
    await queryRunner.query(`
      CREATE TYPE "user_role_enum" AS ENUM
        ('admin', 'manager', 'staff', 'client_primary', 'client_delegate')
    `);
    await queryRunner.query(`
      CREATE TYPE "admin_audit_action_enum" AS ENUM (
        'user_created', 'client_provisioned', 'role_changed', 'permission_granted',
        'password_reset', 'user_deactivated', 'user_reactivated',
        'two_factor_enabled', 'two_factor_reset', 'sessions_revoked'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email"                    citext NOT NULL,
        "full_name"                text NOT NULL,
        "password_hash"            text NOT NULL,
        "user_type"                "user_type_enum" NOT NULL,
        "role"                     "user_role_enum" NOT NULL,
        "client_id"                uuid,
        "delegate_engagement_id"   uuid,
        "is_active"                boolean NOT NULL DEFAULT true,
        "totp_secret"              text,
        "two_factor_enabled"       boolean NOT NULL DEFAULT false,
        "must_change_password"     boolean NOT NULL DEFAULT false,
        "temp_password_expires_at" timestamptz,
        "failed_login_attempts"    integer NOT NULL DEFAULT 0,
        "locked_until"             timestamptz,
        "last_login_at"            timestamptz,
        "created_at"               timestamptz NOT NULL DEFAULT now(),
        "updated_at"               timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_email" ON "users" ("email")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_users_client_id" ON "users" ("client_id")`,
    );
    // A client login must always be scoped to a client_id; a staff login must not be.
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "chk_users_client_scope" CHECK (
        (user_type = 'client' AND client_id IS NOT NULL) OR
        (user_type = 'staff'  AND client_id IS NULL)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "sessions" (
        "id"                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"            uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "refresh_token_hash" text NOT NULL,
        "user_agent"         text,
        "ip_address"         text,
        "step_up_at"         timestamptz,
        "revoked_at"         timestamptz,
        "expires_at"         timestamptz NOT NULL,
        "last_used_at"       timestamptz NOT NULL DEFAULT now(),
        "created_at"         timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_sessions_user_id" ON "sessions" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "admin_audit_log" (
        "id"             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "action"         "admin_audit_action_enum" NOT NULL,
        "actor_user_id"  uuid,
        "target_user_id" uuid,
        "metadata"       jsonb NOT NULL DEFAULT '{}'::jsonb,
        "ip_address"     text,
        "created_at"     timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_audit_actor" ON "admin_audit_log" ("actor_user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_audit_target" ON "admin_audit_log" ("target_user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_audit_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "admin_audit_action_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "user_role_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "user_type_enum"`);
  }
}
