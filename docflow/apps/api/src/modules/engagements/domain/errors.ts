/**
 * Ported from Part B (`part-b-engagement-checklist/src/errors.ts`), unchanged.
 * The `code` values map cleanly onto HTTP status via DomainExceptionFilter.
 */
export class DomainError extends Error {
  constructor(
    message: string,
    public readonly code: 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT' | 'VALIDATION',
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
