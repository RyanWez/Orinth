import { MockSupplierAdapter } from "./adapters/mock";
import { ResellCodesAdapter } from "./adapters/resellcodes";
import { SupplierRegistry } from "./registry";

export interface CreateSupplierRegistryOptions {
  resellCodesApiKey?: string;
  resellCodesBaseUrl?: string;
  resellCodesTimeoutMs?: number;
  resellCodesMinRequestIntervalMs?: number;
}

export function createSupplierRegistry(
  options: CreateSupplierRegistryOptions = {},
): SupplierRegistry {
  const registry = new SupplierRegistry().register(new MockSupplierAdapter());

  const apiKey = options.resellCodesApiKey?.trim();
  if (apiKey) {
    registry.register(
      new ResellCodesAdapter({
        apiKey,
        baseUrl: options.resellCodesBaseUrl,
        timeoutMs: options.resellCodesTimeoutMs,
        minRequestIntervalMs: options.resellCodesMinRequestIntervalMs,
      }),
    );
  }

  return registry;
}
