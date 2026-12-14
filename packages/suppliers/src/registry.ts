import type { SupplierAdapter } from "./types";

export class SupplierNotFoundError extends Error {
  public readonly supplierCode: string;

  constructor(supplierCode: string) {
    super(`Supplier adapter "${supplierCode}" is not registered`);
    this.name = "SupplierNotFoundError";
    this.supplierCode = supplierCode;
  }
}

export class SupplierRegistry {
  private readonly adapters = new Map<string, SupplierAdapter>();

  register(adapter: SupplierAdapter): this {
    this.adapters.set(adapter.code, adapter);
    return this;
  }

  get(code: string): SupplierAdapter {
    const adapter = this.adapters.get(code);
    if (!adapter) {
      throw new SupplierNotFoundError(code);
    }
    return adapter;
  }

  has(code: string): boolean {
    return this.adapters.has(code);
  }

  list(): ReadonlyArray<SupplierAdapter> {
    return Array.from(this.adapters.values());
  }
}
