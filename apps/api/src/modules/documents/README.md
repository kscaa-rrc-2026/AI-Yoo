# Document Workflow module — integration contract

## Endpoints

- `POST /api/v1/document-requests/:id/uploads` (`multipart/form-data`: `file`, optional `asOfDate`): client self-upload or staff upload-on-behalf. Files are placed in quarantine, scan job queued, and the response reports `scanStatus: pending`.
- `PATCH /api/v1/document-requests/:id/review`: `{ status: "verified" | "rejected", rejectionReason?: string }`; rejection requires a reason.
- `GET /api/v1/document-requests/:id/reuse-suggestions`
- `POST /api/v1/document-requests/:id/reuse`: `{ clientDocumentId, overrideStale?, overrideReason? }`; stale reuse needs both override fields.

All state transitions and their history row are written in one repository transaction. Uploads initially stay in quarantine with `scanStatus: pending` and are inactive, so they cannot appear in reuse suggestions. The BullMQ/ClamAV worker calls `completeCleanUpload(documentId, actor)` only after a clean result; it promotes and activates the object, then performs the submitted-status transition atomically. A malicious object must be deleted/quarantined and never submitted.

## Ports to implement during stitching

`DocumentRepository` is the SQL/ORM adapter over Part C tables. `ObjectStorage` targets the India-region GCS bucket. `MalwareScanner` enqueues the BullMQ ClamAV worker and persists the supplied actor snapshot with the job so a clean-file transition retains the original upload actor. `DocumentEvents` passes `document.status_changed` to Part D. Auth A replaces the `actorFromRequest` stub; Engagement B supplies requests and document policies.

## Rules captured here

- Allowed MIME types and size are policy-driven (default ceiling 15 MB in the policy adapter).
- SHA-256 is calculated before storage; matching active files for the client are reported as duplicates.
- A request can have many files: each upload creates its own `client_documents` row.
- Fresh uploads supersede prior active files of the same client and document type; old files remain auditable.
- Time-bound files require `asOfDate`; staleness transitions current → nearing-expiry (30 days) → stale.
- A client can access only rows for its authenticated `clientId`; staff assignment checks belong in the Auth/Engagement authorization adapter.
