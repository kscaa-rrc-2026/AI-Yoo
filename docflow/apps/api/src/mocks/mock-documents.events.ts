// Event names for the C -> D integration seam (Phase 1 doc, "Integration seams to watch", #2).
// Part D's NotificationsModule listens for these; the real Part C module will emit the same
// event names with the same payload shape once it exists, so the listener needs zero changes.
export const DOCUMENT_STATUS_CHANGED_EVENT = 'document.status-changed';
export const ENGAGEMENT_CREATED_EVENT = 'engagement.created';
