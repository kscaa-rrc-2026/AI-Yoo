import { MigrationInterface, QueryRunner } from 'typeorm';

/** Part D's schema slice (Section 2.1). In the merged repo this runs alongside A/B/C's migrations. */
export class CreateNotificationsTable1752000000000 implements MigrationInterface {
  name = 'CreateNotificationsTable1752000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TYPE "notifications_type_enum" AS ENUM (
        'engagement_started', 'document_rejected', 'document_verified',
        'deadline_reminder', 'overdue_escalation'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "recipientUserId" uuid NOT NULL,
        "type" "notifications_type_enum" NOT NULL,
        "title" text NOT NULL,
        "body" text NOT NULL,
        "relatedEngagementId" uuid,
        "relatedDocumentRequestId" uuid,
        "isRead" boolean NOT NULL DEFAULT false,
        "readAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`CREATE INDEX "IDX_notifications_recipient" ON "notifications" ("recipientUserId")`);
    await queryRunner.query(`CREATE INDEX "IDX_notifications_is_read" ON "notifications" ("isRead")`);
    // Speeds the deadline-reminder job's per-day dedupe check (existsForDocumentRequestToday).
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_doc_request_type_created" ON "notifications" ("relatedDocumentRequestId", "type", "createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP TYPE "notifications_type_enum"`);
  }
}
