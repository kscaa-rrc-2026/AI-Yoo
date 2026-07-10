import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Unified domain schema for the integrated monolith — Parts B, C, D + the shared
 * `document_requests` seam that neither B nor C created on their own.
 *
 * Order matters (spec 8.1 dependency graph): clients/types -> engagements ->
 * document_requests -> checklists -> client_documents -> status history -> notifications.
 * Enum-like columns use text + CHECK so the three parts' string unions map directly.
 */
export class InitDomain1730000000000 implements MigrationInterface {
  name = 'InitDomain1730000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    // ---- Part B: master data ------------------------------------------------
    await q.query(`
      CREATE TABLE "clients" (
        "id"            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "legal_name"    text NOT NULL,
        "display_name"  text NOT NULL,
        "primary_email" text NOT NULL,
        "active"        boolean NOT NULL DEFAULT true,
        "created_at"    timestamptz NOT NULL DEFAULT now(),
        "updated_at"    timestamptz NOT NULL DEFAULT now()
      )
    `);

    await q.query(`
      CREATE TABLE "engagement_types" (
        "id"          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name"        text NOT NULL UNIQUE,
        "description" text,
        "active"      boolean NOT NULL DEFAULT true
      )
    `);

    // document_types carries both B's validity window and C's upload policy.
    await q.query(`
      CREATE TABLE "document_types" (
        "id"                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name"                   text NOT NULL UNIQUE,
        "validity_period_months" integer CHECK (validity_period_months > 0),
        "allowed_mime_types"     text[] NOT NULL DEFAULT ARRAY['application/pdf','image/jpeg','image/png']::text[],
        "max_file_size_bytes"    integer NOT NULL DEFAULT 15728640,
        "active"                 boolean NOT NULL DEFAULT true
      )
    `);

    await q.query(`
      CREATE TABLE "checklist_templates" (
        "id"                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "engagement_type_id" uuid NOT NULL REFERENCES "engagement_types"("id"),
        "version"            integer NOT NULL CHECK (version > 0),
        "name"               text NOT NULL,
        "active"             boolean NOT NULL DEFAULT true,
        UNIQUE ("engagement_type_id", "version")
      )
    `);

    await q.query(`
      CREATE TABLE "checklist_template_items" (
        "id"                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "checklist_template_id" uuid NOT NULL REFERENCES "checklist_templates"("id") ON DELETE CASCADE,
        "document_type_id"     uuid NOT NULL REFERENCES "document_types"("id"),
        "title"                text NOT NULL,
        "instructions"         text,
        "mandatory"            boolean NOT NULL DEFAULT true,
        "display_order"        integer NOT NULL,
        UNIQUE ("checklist_template_id", "display_order")
      )
    `);

    await q.query(`
      CREATE TABLE "engagements" (
        "id"                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "client_id"                  uuid NOT NULL REFERENCES "clients"("id"),
        "engagement_type_id"         uuid NOT NULL REFERENCES "engagement_types"("id"),
        "checklist_template_id"      uuid NOT NULL REFERENCES "checklist_templates"("id"),
        "checklist_template_version" integer NOT NULL,
        "name"                       text NOT NULL,
        "assessment_year"            text,
        "assigned_staff_id"          uuid REFERENCES "users"("id"),
        "due_date"                   timestamptz,
        "status"                     text NOT NULL DEFAULT 'not_started'
                                     CHECK (status IN ('not_started','collecting_documents','under_review','completed','on_hold')),
        "created_by_user_id"         uuid NOT NULL REFERENCES "users"("id"),
        "created_at"                 timestamptz NOT NULL DEFAULT now(),
        "updated_at"                 timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX "engagements_client_status_idx" ON "engagements" ("client_id","status")`);

    // ---- The shared seam: document_requests (B seeds it, C drives it) --------
    await q.query(`
      CREATE TABLE "document_requests" (
        "id"                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "engagement_id"      uuid NOT NULL REFERENCES "engagements"("id") ON DELETE CASCADE,
        "client_id"          uuid NOT NULL REFERENCES "clients"("id"),
        "document_type_id"   uuid NOT NULL REFERENCES "document_types"("id"),
        "checklist_item_id"  uuid,
        "title"              text NOT NULL DEFAULT '',
        "status"             text NOT NULL DEFAULT 'pending'
                             CHECK (status IN ('pending','submitted','verified','rejected','waived')),
        "is_mandatory"       boolean NOT NULL DEFAULT true,
        "client_document_id" uuid,
        "received_at"        timestamptz,
        "verified_at"        timestamptz,
        "verified_by"        uuid REFERENCES "users"("id"),
        "rejection_reason"   text,
        "submission_source"  text CHECK (submission_source IN ('internal_upload','client_upload')),
        "due_date"           timestamptz,
        "requested_at"       timestamptz NOT NULL DEFAULT now(),
        "created_by_user_id" uuid REFERENCES "users"("id"),
        "created_at"         timestamptz NOT NULL DEFAULT now(),
        "updated_at"         timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX "document_requests_engagement_idx" ON "document_requests" ("engagement_id")`);
    await q.query(`CREATE INDEX "document_requests_client_idx" ON "document_requests" ("client_id")`);

    await q.query(`
      CREATE TABLE "engagement_checklists" (
        "id"                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "engagement_id"       uuid NOT NULL REFERENCES "engagements"("id") ON DELETE CASCADE,
        "template_item_id"    uuid NOT NULL REFERENCES "checklist_template_items"("id"),
        "document_type_id"    uuid NOT NULL REFERENCES "document_types"("id"),
        "document_request_id" uuid UNIQUE,
        "title"               text NOT NULL,
        "instructions"        text,
        "mandatory"           boolean NOT NULL,
        "display_order"       integer NOT NULL,
        "disposition"         text NOT NULL DEFAULT 'required'
                              CHECK (disposition IN ('required','waived','not_applicable')),
        "disposition_reason"  text,
        "changed_by_user_id"  uuid REFERENCES "users"("id"),
        "changed_at"          timestamptz,
        UNIQUE ("engagement_id","display_order")
      )
    `);

    // ---- Part C: document vault + audit -------------------------------------
    await q.query(`
      CREATE TABLE "client_documents" (
        "id"                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "client_id"         uuid NOT NULL REFERENCES "clients"("id"),
        "document_type_id"  uuid NOT NULL REFERENCES "document_types"("id"),
        "request_id"        uuid NOT NULL REFERENCES "document_requests"("id"),
        "file_url"          text NOT NULL,
        "file_hash"         text NOT NULL,
        "original_name"     text NOT NULL,
        "mime_type"         text NOT NULL,
        "size_bytes"        integer NOT NULL CHECK (size_bytes > 0),
        "as_of_date"        date,
        "uploaded_at"       timestamptz NOT NULL DEFAULT now(),
        "uploaded_by"       uuid NOT NULL REFERENCES "users"("id"),
        "staleness_status"  text NOT NULL CHECK (staleness_status IN ('current','nearing_expiry','stale')),
        "superseded_by_id"  uuid REFERENCES "client_documents"("id"),
        "is_active"         boolean NOT NULL DEFAULT true
      )
    `);
    await q.query(`CREATE INDEX "client_documents_active_type_idx" ON "client_documents" ("client_id","document_type_id") WHERE is_active`);
    await q.query(`CREATE INDEX "client_documents_client_hash_idx" ON "client_documents" ("client_id","file_hash") WHERE is_active`);

    // Now close the circular FK: document_requests.client_document_id -> client_documents.
    await q.query(`
      ALTER TABLE "document_requests"
      ADD CONSTRAINT "document_requests_client_document_fk"
      FOREIGN KEY ("client_document_id") REFERENCES "client_documents"("id")
    `);

    await q.query(`
      CREATE TABLE "document_status_history" (
        "id"                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "document_request_id" uuid NOT NULL REFERENCES "document_requests"("id"),
        "from_status"         text,
        "to_status"           text NOT NULL CHECK (to_status IN ('pending','submitted','verified','rejected','waived')),
        "changed_by_user_id"  uuid REFERENCES "users"("id"),
        "changed_by_source"   text NOT NULL CHECK (changed_by_source IN ('staff_portal','client_portal','system_automation')),
        "notes"               text,
        "created_at"          timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX "document_status_history_request_created_idx" ON "document_status_history" ("document_request_id","created_at")`);

    // ---- Part D: notifications ---------------------------------------------
    await q.query(`
      CREATE TABLE "notifications" (
        "id"                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "recipient_user_id"           uuid NOT NULL REFERENCES "users"("id"),
        "type"                        text NOT NULL CHECK (type IN
          ('engagement_started','document_submitted','document_verified','document_rejected','deadline_reminder','overdue_escalation')),
        "title"                       text NOT NULL,
        "body"                        text NOT NULL,
        "related_engagement_id"       uuid,
        "related_document_request_id" uuid,
        "is_read"                     boolean NOT NULL DEFAULT false,
        "read_at"                     timestamptz,
        "created_at"                  timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX "notifications_recipient_idx" ON "notifications" ("recipient_user_id")`);
    await q.query(`CREATE INDEX "notifications_unread_idx" ON "notifications" ("recipient_user_id","is_read")`);
    await q.query(`CREATE INDEX "notifications_dedupe_idx" ON "notifications" ("related_document_request_id","type","created_at")`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "notifications"`);
    await q.query(`DROP TABLE IF EXISTS "document_status_history"`);
    await q.query(`ALTER TABLE IF EXISTS "document_requests" DROP CONSTRAINT IF EXISTS "document_requests_client_document_fk"`);
    await q.query(`DROP TABLE IF EXISTS "client_documents"`);
    await q.query(`DROP TABLE IF EXISTS "engagement_checklists"`);
    await q.query(`DROP TABLE IF EXISTS "document_requests"`);
    await q.query(`DROP TABLE IF EXISTS "engagements"`);
    await q.query(`DROP TABLE IF EXISTS "checklist_template_items"`);
    await q.query(`DROP TABLE IF EXISTS "checklist_templates"`);
    await q.query(`DROP TABLE IF EXISTS "document_types"`);
    await q.query(`DROP TABLE IF EXISTS "engagement_types"`);
    await q.query(`DROP TABLE IF EXISTS "clients"`);
  }
}
