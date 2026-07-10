-- Part B tables. Apply after the shared users and document_requests tables exist.
CREATE TABLE clients (
  id uuid PRIMARY KEY,
  legal_name text NOT NULL,
  display_name text NOT NULL,
  primary_email text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE engagement_types (
  id uuid PRIMARY KEY,
  name text NOT NULL UNIQUE,
  description text,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE document_types (
  id uuid PRIMARY KEY,
  name text NOT NULL UNIQUE,
  validity_period_months integer CHECK (validity_period_months > 0),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE checklist_templates (
  id uuid PRIMARY KEY,
  engagement_type_id uuid NOT NULL REFERENCES engagement_types(id),
  version integer NOT NULL CHECK (version > 0),
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (engagement_type_id, version)
);

CREATE TABLE checklist_template_items (
  id uuid PRIMARY KEY,
  checklist_template_id uuid NOT NULL REFERENCES checklist_templates(id) ON DELETE CASCADE,
  document_type_id uuid NOT NULL REFERENCES document_types(id),
  title text NOT NULL,
  instructions text,
  mandatory boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL,
  UNIQUE (checklist_template_id, display_order)
);

CREATE TABLE engagements (
  id uuid PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES clients(id),
  engagement_type_id uuid NOT NULL REFERENCES engagement_types(id),
  checklist_template_id uuid NOT NULL REFERENCES checklist_templates(id),
  checklist_template_version integer NOT NULL,
  name text NOT NULL,
  due_date timestamptz,
  status text NOT NULL CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
  created_by_user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE engagement_checklists (
  id uuid PRIMARY KEY,
  engagement_id uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  template_item_id uuid NOT NULL REFERENCES checklist_template_items(id),
  document_type_id uuid NOT NULL REFERENCES document_types(id),
  document_request_id uuid UNIQUE,
  title text NOT NULL,
  instructions text,
  mandatory boolean NOT NULL,
  display_order integer NOT NULL,
  disposition text NOT NULL DEFAULT 'required' CHECK (disposition IN ('required', 'waived', 'not_applicable')),
  disposition_reason text,
  changed_by_user_id uuid REFERENCES users(id),
  changed_at timestamptz,
  CHECK ((disposition = 'required' AND disposition_reason IS NULL) OR (disposition <> 'required' AND disposition_reason IS NOT NULL)),
  UNIQUE (engagement_id, display_order)
);

CREATE INDEX engagements_client_status_idx ON engagements (client_id, status);
CREATE INDEX engagement_checklists_engagement_idx ON engagement_checklists (engagement_id, display_order);
