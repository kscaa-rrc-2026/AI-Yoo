export class DomainError extends Error {
  constructor(
    message: string,
    public readonly code: "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "VALIDATION",
  ) {
    super(message);
    this.name = "DomainError";
  }
}
