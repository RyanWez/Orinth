import { describe, expect, it } from "vitest";
import { createSupplierRegistry } from "./factory";
import { SupplierNotFoundError, SupplierRegistry } from "./registry";

describe("SupplierRegistry & createSupplierRegistry", () => {
  it("registers mock supplier by default and conditionally registers resellcodes", async () => {
    const withoutKey = createSupplierRegistry();
    expect(withoutKey.has("mock")).toBe(true);
    expect(withoutKey.has("resellcodes")).toBe(false);

    const mockCategories = await withoutKey.get("mock").listCatalogCategories();
    expect(mockCategories.map((c) => c.externalCategoryId)).toEqual([
      "mlbb_global",
      "pubg_mobile_global",
      "hok_global",
    ]);

    const withKey = createSupplierRegistry({ resellCodesApiKey: "rsc_live_dummy" });
    expect(withKey.has("mock")).toBe(true);
    expect(withKey.has("resellcodes")).toBe(true);
  });

  it("throws SupplierNotFoundError for unknown supplier codes", () => {
    const registry = new SupplierRegistry();
    expect(() => registry.get("nonexistent")).toThrow(SupplierNotFoundError);
  });
});
