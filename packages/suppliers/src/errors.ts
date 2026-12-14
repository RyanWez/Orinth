export interface SupplierAdapterErrorOptions {
  supplierCode: string;
  httpStatus?: number;
  retryable: boolean;
  upstreamCode?: string;
  cause?: unknown;
}

export class SupplierAdapterError extends Error {
  public readonly supplierCode: string;
  public readonly httpStatus?: number;
  public readonly retryable: boolean;
  public readonly upstreamCode?: string;

  constructor(message: string, options: SupplierAdapterErrorOptions) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.supplierCode = options.supplierCode;
    this.httpStatus = options.httpStatus;
    this.retryable = options.retryable;
    this.upstreamCode = options.upstreamCode;
  }
}

export class SupplierAuthError extends SupplierAdapterError {
  constructor(message: string, options: Omit<SupplierAdapterErrorOptions, "retryable">) {
    super(message, { ...options, retryable: false });
  }
}

export class SupplierRateLimitError extends SupplierAdapterError {
  public readonly retryAfterSeconds: number;

  constructor(
    message: string,
    options: Omit<SupplierAdapterErrorOptions, "retryable"> & {
      retryAfterSeconds: number;
    },
  ) {
    super(message, { ...options, retryable: true });
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export class SupplierSchemaError extends SupplierAdapterError {
  public readonly details?: unknown;

  constructor(
    message: string,
    options: Omit<SupplierAdapterErrorOptions, "retryable"> & {
      details?: unknown;
    },
  ) {
    super(message, { ...options, retryable: false });
    this.details = options.details;
  }
}
