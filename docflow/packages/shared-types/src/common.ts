// ============================================================================
// Cross-cutting contract shapes (spec 8.2).
// ============================================================================

/** Every entity ID is a UUID string, never an auto-increment int (spec 8.2 rule 6). */
export type UUID = string;

/** ISO-8601 UTC timestamp on the wire; frontends convert to IST (spec 8.2 rule 8). */
export type ISODateString = string;

/** Standard pagination request (spec 8.2 rule 7). */
export interface PaginationQuery {
  page?: number;
  pageSize?: number;
}

/** Standard list envelope — agreed once, used by every list endpoint (spec 8.2 rule 7). */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}
