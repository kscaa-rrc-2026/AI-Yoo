# Part C — Document Workflow & Storage

This workspace was empty when this module was started.  Part C is therefore
implemented as an integration-ready NestJS module, not as a second copy of
the Auth, Engagement, Notification, or portal modules.

## Ownership

- `client_documents`, `document_requests`, and `document_status_history`
- client and staff upload flows
- server-side file validation, SHA-256 duplicate detection, malware-scan jobs,
  reusable-document suggestions, document verification/rejection, and daily
  staleness refresh

## Required collaborators (mockable ports)

- **Auth (A):** supplies `Actor` for each request.
- **Engagements (B):** creates requests and resolves the owning client and
  document-type policy.
- **Notifications (D):** consumes the emitted `document.status_changed`
  domain event. This module does not write notification rows.

The API and port details are in `apps/api/src/modules/documents/README.md`.
