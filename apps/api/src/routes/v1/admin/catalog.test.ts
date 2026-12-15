import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../test/test-app";

describe("Admin Catalog API (/api/v1/admin)", () => {
  it("enforces authentication (401) and RBAC role check (403 for CUSTOMER)", async () => {
    const { app } = createTestApp();

    const unauth = await app.request("/api/v1/admin/suppliers");
    expect(unauth.status).toBe(401);

    const customer = await app.request("/api/v1/admin/suppliers", {
      headers: { "x-test-role": "CUSTOMER" },
    });
    expect(customer.status).toBe(403);
  });

  it("allows ADMIN to sync supplier, configure exchange rate, and publish/price a game", async () => {
    const { app } = createTestApp();
    const adminHeaders = {
      "x-test-role": "ADMIN",
      "content-type": "application/json",
    };

    const rateRes = await app.request("/api/v1/admin/exchange-rates", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        baseCurrency: "USD",
        quoteCurrency: "MMK",
        rateScaled4: 45_000_000,
      }),
    });
    expect(rateRes.status).toBe(200);
    const rateJson = (await rateRes.json()) as {
      ok: boolean;
      data: { roundingStepMinor: number };
    };
    expect(rateJson.data.roundingStepMinor).toBe(50);

    const brandsSyncRes = await app.request("/api/v1/admin/suppliers/mock/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ scope: "BRANDS" }),
    });
    expect(brandsSyncRes.status).toBe(200);

    const offerSyncRes = await app.request("/api/v1/admin/suppliers/mock/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        scope: "CATEGORY_OFFERS",
        externalCategoryId: "mlbb_global",
      }),
    });
    expect(offerSyncRes.status).toBe(200);

    const adminProductsRes = await app.request("/api/v1/admin/catalog/products", {
      headers: { "x-test-role": "ADMIN" },
    });
    expect(adminProductsRes.status).toBe(200);
    const adminProductsJson = (await adminProductsRes.json()) as {
      data: {
        items: Array<{
          id: string;
          externalCategoryId: string;
          isPublished: boolean;
          offers: Array<{ id: string; externalOfferId: string }>;
        }>;
      };
    };

    const mlbb = adminProductsJson.data.items.find(
      (item) => item.externalCategoryId === "mlbb_global",
    )!;
    expect(mlbb.isPublished).toBe(false);

    const patchProductRes = await app.request(`/api/v1/admin/catalog/products/${mlbb.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({
        customName: "MLBB VIP Shop",
        isPublished: true,
        isFeatured: true,
      }),
    });
    expect(patchProductRes.status).toBe(200);

    const weeklyOffer = mlbb.offers.find((o) => o.externalOfferId === "weekly_diamond_pass")!;
    const patchOfferRes = await app.request(`/api/v1/admin/catalog/offers/${weeklyOffer.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({
        fixedSellingPriceMinor: 8500,
        fixedSellingCurrency: "MMK",
        groupName: "Weekly Specials",
      }),
    });
    expect(patchOfferRes.status).toBe(200);
    const patchOfferJson = (await patchOfferRes.json()) as {
      data: { groupName: string | null; resolvedGroup: string };
    };
    expect(patchOfferJson.data.groupName).toBe("Weekly Specials");
    expect(patchOfferJson.data.resolvedGroup).toBe("Weekly Specials");

    const publicRes = await app.request("/api/v1/catalog/products/mobile-legends-global");
    expect(publicRes.status).toBe(200);
    const publicJson = (await publicRes.json()) as {
      data: {
        name: string;
        isFeatured: boolean;
        offers: Array<{
          id: string;
          group: string;
          price: { amountMinor: number; currency: string };
        }>;
      };
    };
    expect(publicJson.data.name).toBe("MLBB VIP Shop");
    expect(publicJson.data.isFeatured).toBe(true);
    expect(publicJson.data.offers.find((o) => o.id === weeklyOffer.id)?.price).toEqual({
      amountMinor: 8500,
      currency: "MMK",
    });
    expect(publicJson.data.offers.find((o) => o.id === weeklyOffer.id)?.group).toBe(
      "Weekly Specials",
    );

    const runsRes = await app.request("/api/v1/admin/suppliers/mock/sync-runs", {
      headers: { "x-test-role": "ADMIN" },
    });
    expect(runsRes.status).toBe(200);
    const runsJson = (await runsRes.json()) as { data: unknown[] };
    expect(runsJson.data.length).toBeGreaterThanOrEqual(2);
  });

  it("supports atomic bulk pause and selective activation of offers", async () => {
    const { app } = createTestApp();
    const adminHeaders = {
      "x-test-role": "ADMIN",
      "content-type": "application/json",
    };

    await app.request("/api/v1/admin/exchange-rates", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        baseCurrency: "USD",
        quoteCurrency: "MMK",
        rateScaled4: 45_000_000,
      }),
    });

    await app.request("/api/v1/admin/suppliers/mock/sync", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        scope: "CATEGORY_OFFERS",
        externalCategoryId: "mlbb_global",
        autoPublishNew: true,
      }),
    });

    const listRes = await app.request("/api/v1/admin/catalog/products", {
      headers: { "x-test-role": "ADMIN" },
    });
    const listJson = (await listRes.json()) as {
      data: {
        items: Array<{
          id: string;
          slug: string;
          offers: Array<{ id: string; externalOfferId: string; isPublished: boolean }>;
        }>;
      };
    };
    const mlbb = listJson.data.items[0]!;
    expect(mlbb.offers.length).toBeGreaterThanOrEqual(2);

    // Pause all offers -> public product should expose 0 offers
    const pauseAllRes = await app.request(
      `/api/v1/admin/catalog/products/${mlbb.id}/offers/bulk-visibility`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ isPublished: false }),
      },
    );
    expect(pauseAllRes.status).toBe(200);

    const publicAfterPause = (await (
      await app.request(`/api/v1/catalog/products/${mlbb.slug}`)
    ).json()) as { data: { offers: Array<{ id: string }> } };
    expect(publicAfterPause.data.offers).toHaveLength(0);

    // Activate ONLY weekly_diamond_pass
    const weekly = mlbb.offers.find((o) => o.externalOfferId === "weekly_diamond_pass")!;
    const activateOneRes = await app.request(
      `/api/v1/admin/catalog/products/${mlbb.id}/offers/bulk-visibility`,
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ isPublished: true, offerIds: [weekly.id] }),
      },
    );
    expect(activateOneRes.status).toBe(200);

    const publicAfterActivateOne = (await (
      await app.request(`/api/v1/catalog/products/${mlbb.slug}`)
    ).json()) as { data: { offers: Array<{ id: string }> } };
    expect(publicAfterActivateOne.data.offers).toHaveLength(1);
    expect(publicAfterActivateOne.data.offers[0]?.id).toBe(weekly.id);

    // Missing product returns 404
    const notFoundRes = await app.request(
      "/api/v1/admin/catalog/products/does-not-exist/offers/bulk-visibility",
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ isPublished: false }),
      },
    );
    expect(notFoundRes.status).toBe(404);
  });
});
