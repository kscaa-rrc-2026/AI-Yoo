# Part B: Engagement & Checklist Engine

This module implements only the Part B work package from the product plan:

- client and engagement lifecycle services;
- versioned checklist templates;
- checklist cloning during engagement creation;
- creation of document-request seeds for Part C;
- checklist completion, waived, and not-applicable rules.

It intentionally does not implement authentication (Part A), document storage or document status transitions (Part C), or notifications and portals (Part D).

## Integration boundaries

`ActorIdentity` is supplied by Part A's auth middleware. `DocumentRequestWriter` is the Part B -> Part C seam: the production adapter should insert the supplied request seeds in the same database transaction as the engagement and checklist rows. `DocumentRequestStatus` should be replaced by the shared status enum once the shared foundation package is available.

## Run after workspace integration

```sh
pnpm install
pnpm --filter @docflow/engagement-checklist check
pnpm --filter @docflow/engagement-checklist test
```
