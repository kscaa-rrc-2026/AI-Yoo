# Part B API Contract

The host API supplies `ActorIdentity` after Part A authentication and serializes `DomainError` as its normal error envelope. All identifiers are UUIDs and timestamps are UTC ISO-8601 strings on the wire.

## Clients

`POST /clients` accepts `{ legalName, displayName, primaryEmail }` and returns a `Client`.

`PATCH /clients/:clientId` accepts any of `{ legalName, displayName, primaryEmail, active }` and returns the updated `Client`.

Both endpoints require a staff actor.

## Engagements

`POST /engagements` accepts:

```json
{
  "clientId": "uuid",
  "engagementTypeId": "uuid",
  "templateId": "uuid",
  "name": "FY 2026 annual filing",
  "dueDate": "2026-09-30T00:00:00.000Z"
}
```

It creates the engagement, immutable copied checklist rows, and one Part C `document_request` seed per checklist item in one transaction. The response is the created `Engagement`.

`GET /engagements/:engagementId/progress` returns:

```json
{
  "totalMandatory": 8,
  "verifiedMandatory": 5,
  "waivedMandatory": 1,
  "notApplicableMandatory": 0,
  "completionPercent": 71
}
```

Client actors may access only their own engagement. Staff actors may access all engagements.

`POST /engagements/:engagementId/checklist/:itemId/disposition` accepts:

```json
{ "disposition": "waived", "reason": "Provided in prior filing" }
```

`disposition` is either `waived` or `not_applicable`; the non-empty reason and the acting staff user are persisted. Such entries are excluded from the required-document progress denominator.

## Part C seam

The host's `DocumentRequestWriter.createForEngagement` adapter must persist `DocumentRequestSeed` records in Part C's `document_requests` table within the transaction started by `EngagementRepository.withinTransaction`. It must return IDs in the same order as the provided seed list.
