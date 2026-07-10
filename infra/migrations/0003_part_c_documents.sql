-- Part C only. Run after the shared foundation defines UUID generation, users,
-- clients, engagements, document_types, and the shared enum types.
CREATE TABLE client_documents (
  id uuid PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES clients(id),
  document_type_id uuid NOT NULL REFERENCES document_types(id),
  request_id uuid NOT NULL REFERENCES document_requests(id),
  file_url text NOT NULL,
  file_hash text NOT NULL,
  original_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  as_of_date date,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  uploaded_by uuid NOT NULL REFERENCES users(id),
  staleness_status text NOT NULL CHECK (staleness_status IN ('current','nearing_expiry','stale')),
  superseded_by_id uuid REFERENCES client_documents(id),
  is_active boolean NOT NULL DEFAULT true
);
CREATE INDEX client_documents_active_type_idx ON client_documents (client_id, document_type_id) WHERE is_active;
CREATE INDEX client_documents_client_hash_idx ON client_documents (client_id, file_hash) WHERE is_active;

CREATE TABLE document_status_history (
  id uuid PRIMARY KEY,
  document_request_id uuid NOT NULL REFERENCES document_requests(id),
  from_status text,
  to_status text NOT NULL CHECK (to_status IN ('pending','submitted','verified','rejected','waived')),
  changed_by_user_id uuid REFERENCES users(id),
  changed_by_source text NOT NULL CHECK (changed_by_source IN ('staff_portal','client_portal','system_automation')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_status_history_request_created_idx ON document_status_history (document_request_id, created_at);

-- The Part B/shared migration owns document_requests. These additions preserve
-- support for multiple attachments through client_documents.request_id.
ALTER TABLE document_requests
  ADD COLUMN IF NOT EXISTS client_document_id uuid REFERENCES client_documents(id),
  ADD COLUMN IF NOT EXISTS received_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS submission_source text CHECK (submission_source IN ('internal_upload','client_upload'));
