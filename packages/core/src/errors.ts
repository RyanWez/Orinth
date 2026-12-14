export class DomainError extends Error {
  public readonly code: string;
  public readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("VALIDATION_ERROR", message, details);
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("NOT_FOUND", message, details);
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("CONFLICT", message, details);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = "Authentication required", details?: unknown) {
    super("UNAUTHORIZED", message, details);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = "Forbidden", details?: unknown) {
    super("FORBIDDEN", message, details);
  }
}

export class SupplierIntegrationError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("SUPPLIER_INTEGRATION_ERROR", message, details);
  }
}
