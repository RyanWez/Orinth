import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test/test-app";

const VALID_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);

async function seedPublishedOffer(app: ReturnType<typeof createTestApp>["app"]) {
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
    body: JSON.stringify({ scope: "BRANDS" }),
  });

  await app.request("/api/v1/admin/suppliers/mock/sync", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      scope: "CATEGORY_OFFERS",
      externalCategoryId: "mlbb_global",
    }),
  });

  const adminProductsRes = await app.request("/api/v1/admin/catalog/products", {
    headers: { "x-test-role": "ADMIN" },
  });
  const adminProductsJson = (await adminProductsRes.json()) as {
    data: {
      items: Array<{
        id: string;
        externalCategoryId: string;
        offers: Array<{ id: string; externalOfferId: string }>;
      }>;
    };
  };

  const mlbb = adminProductsJson.data.items.find(
    (item) => item.externalCategoryId === "mlbb_global",
  )!;
  await app.request(`/api/v1/admin/catalog/products/${mlbb.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ isPublished: true }),
  });

  const weeklyOffer = mlbb.offers.find((offer) => offer.externalOfferId === "weekly_diamond_pass")!;
  await app.request(`/api/v1/admin/catalog/offers/${weeklyOffer.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({
      isPublished: true,
      fixedSellingPriceMinor: 8_500,
      fixedSellingCurrency: "MMK",
    }),
  });

  return weeklyOffer.id;
}

describe("Orders, Payment Slips & Wallet API", () => {
  it("supports guest KPay order creation, slip PNG upload, token tracking, and admin approval", async () => {
    const { app, scheduler, mediaStorage } = createTestApp();
    const offerId = await seedPublishedOffer(app);

    const methodsRes = await app.request("/api/v1/orders/payment-methods");
    expect(methodsRes.status).toBe(200);
    const methodsJson = (await methodsRes.json()) as {
      data: Array<{ method: string; accountNumber: string }>;
    };
    expect(methodsJson.data.map((m) => m.method)).toEqual(["KPAY", "WAVEPAY"]);

    const createRes = await app.request("/api/v1/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        offerId,
        quantity: 1,
        currency: "MMK",
        paymentMethod: "KPAY",
        targetAccount: { player_id: "12345678", zone_id: "3005" },
        contactPhone: "09988776655",
        channel: "WEB",
        idempotencyKey: "api-guest-kpay-1",
      }),
    });
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as {
      data: {
        id: string;
        orderNumber: string;
        trackingToken: string;
        status: string;
        totalPrice: { amountMinor: number; currency: string };
      };
    };
    const order = createJson.data;
    expect(order.totalPrice).toEqual({ amountMinor: 8_500, currency: "MMK" });
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.trackingToken).toBeTruthy();

    // Token required for guest order tracking
    const deniedRes = await app.request(`/api/v1/orders/${order.orderNumber}`);
    expect(deniedRes.status).toBe(403);

    const trackRes = await app.request(
      `/api/v1/orders/${order.orderNumber}?token=${order.trackingToken}`,
    );
    expect(trackRes.status).toBe(200);

    // Multipart PNG payment slip upload & public /media/slips retrieval
    const slipForm = new FormData();
    slipForm.append("file", new File([VALID_PNG], "kpay-slip.png", { type: "image/png" }));
    const uploadRes = await app.request(
      `/api/v1/orders/${order.id}/payment-slip/upload?token=${order.trackingToken}`,
      {
        method: "POST",
        body: slipForm,
      },
    );
    expect(uploadRes.status).toBe(200);
    const uploadJson = (await uploadRes.json()) as {
      data: { key: string; url: string };
    };
    expect(uploadJson.data.key.startsWith("slips/")).toBe(true);
    expect(mediaStorage.objects.has(uploadJson.data.key)).toBe(true);

    const mediaRes = await app.request(`/media/${uploadJson.data.key}`);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get("content-type")).toBe("image/png");

    // Submit payment slip details
    const submitSlipRes = await app.request(
      `/api/v1/orders/${order.orderNumber}/payment-slip?token=${order.trackingToken}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          paymentMethod: "KPAY",
          transactionRef: "KP-2026-0001",
          senderName: "Aung Kyaw",
          senderPhone: "09777666555",
          amountMinor: 8_500,
          slipImageUrl: uploadJson.data.url,
        }),
      },
    );
    expect(submitSlipRes.status).toBe(200);

    // Admin lists orders and approves slip
    const adminListRes = await app.request(
      "/api/v1/admin/orders?paymentReviewStatus=PENDING_REVIEW",
      {
        headers: { "x-test-role": "ADMIN" },
      },
    );
    expect(adminListRes.status).toBe(200);
    const adminListJson = (await adminListRes.json()) as {
      data: { items: Array<{ id: string }> };
    };
    expect(adminListJson.data.items.some((item) => item.id === order.id)).toBe(true);

    const approveRes = await app.request(`/api/v1/admin/orders/${order.id}/payment-review`, {
      method: "POST",
      headers: {
        "x-test-role": "ADMIN",
        "x-test-user-id": "admin_op_1",
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision: "APPROVE", reviewNote: "Verified receipt" }),
    });
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as {
      data: { status: string; paymentSubmission: { status: string } };
    };
    expect(approveJson.data.status).toBe("PAID");
    expect(approveJson.data.paymentSubmission.status).toBe("APPROVED");
    expect(scheduler.enqueuedFulfillments).toHaveLength(1);
    expect(scheduler.enqueuedFulfillments[0]?.orderId).toBe(order.id);
  });

  it("enforces RBAC, customer ownership, admin wallet adjustment, wallet checkout, and retry fulfillment", async () => {
    const { app, orderRepo, scheduler } = createTestApp();
    const offerId = await seedPublishedOffer(app);

    // Admin routes reject unauthenticated (401) and CUSTOMER (403)
    expect((await app.request("/api/v1/admin/orders")).status).toBe(401);
    expect(
      (
        await app.request("/api/v1/admin/orders", {
          headers: { "x-test-role": "CUSTOMER", "x-test-user-id": "cust_a" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request("/api/v1/admin/wallet/adjust", {
          method: "POST",
          headers: {
            "x-test-role": "CUSTOMER",
            "x-test-user-id": "cust_a",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            userId: "cust_a",
            currency: "MMK",
            amountMinor: 5_000,
            referenceId: "hack-1",
          }),
        })
      ).status,
    ).toBe(403);

    // Admin credits customer A's wallet
    const adjustRes = await app.request("/api/v1/admin/wallet/adjust", {
      method: "POST",
      headers: {
        "x-test-role": "ADMIN",
        "x-test-user-id": "admin_op_1",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        userId: "cust_a",
        currency: "MMK",
        amountMinor: 20_000,
        type: "TOPUP_CREDIT",
        referenceId: "topup-cust-a-20k",
        note: "Cash deposit",
      }),
    });
    expect(adjustRes.status).toBe(200);

    const walletRes = await app.request("/api/v1/wallet?currency=MMK", {
      headers: { "x-test-role": "CUSTOMER", "x-test-user-id": "cust_a" },
    });
    expect(walletRes.status).toBe(200);
    const walletJson = (await walletRes.json()) as {
      data: { account: { balanceMinor: number } };
    };
    expect(walletJson.data.account.balanceMinor).toBe(20_000);

    // Customer A places WALLET order
    const orderRes = await app.request("/api/v1/orders", {
      method: "POST",
      headers: {
        "x-test-role": "CUSTOMER",
        "x-test-user-id": "cust_a",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        offerId,
        quantity: 1,
        currency: "MMK",
        paymentMethod: "WALLET",
        targetAccount: { player_id: "11223344", zone_id: "2002" },
        channel: "WEB",
        idempotencyKey: "api-wallet-cust-a-1",
      }),
    });
    expect(orderRes.status).toBe(201);
    const orderJson = (await orderRes.json()) as {
      data: { id: string; orderNumber: string; status: string };
    };
    expect(orderJson.data.status).toBe("PAID");
    expect(scheduler.enqueuedFulfillments).toHaveLength(1);

    // Customer A sees it in /me, Customer B cannot access it
    const meRes = await app.request("/api/v1/orders/me", {
      headers: { "x-test-role": "CUSTOMER", "x-test-user-id": "cust_a" },
    });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { data: Array<{ id: string }> };
    expect(meJson.data.map((item) => item.id)).toContain(orderJson.data.id);

    const custBRes = await app.request(`/api/v1/orders/${orderJson.data.id}`, {
      headers: { "x-test-role": "CUSTOMER", "x-test-user-id": "cust_b" },
    });
    expect(custBRes.status).toBe(403);

    // Mark fulfillment FAILED and let ADMIN retry
    const ful = orderRepo.fulfillments.get(orderJson.data.id)!;
    await orderRepo.updateFulfillmentAndOrder(
      ful.id,
      { status: "FAILED", failureReason: "Simulated outage" },
      { status: "FAILED" },
    );

    const retryRes = await app.request(
      `/api/v1/admin/orders/${orderJson.data.id}/retry-fulfillment`,
      {
        method: "POST",
        headers: { "x-test-role": "ADMIN", "x-test-user-id": "admin_op_1" },
      },
    );
    expect(retryRes.status).toBe(200);
    expect(scheduler.enqueuedFulfillments).toHaveLength(2);
  });

  it("allows admin to update KPay/WavePay accounts and blocks USD on KPay orders", async () => {
    const { app } = createTestApp();
    const offerId = await seedPublishedOffer(app);

    const putRes = await app.request("/api/v1/admin/payment-accounts", {
      method: "PUT",
      headers: {
        "x-test-role": "ADMIN",
        "x-test-user-id": "admin_op_1",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        method: "KPAY",
        accountName: "Kyaw Zin",
        accountNumber: "09-444-555-666",
        qrImageUrl: "http://localhost:4000/media/custom/kpay-qr.png",
        note: "Send exact MMK total",
        isActive: true,
      }),
    });
    expect(putRes.status).toBe(200);

    const publicMethodsRes = await app.request("/api/v1/orders/payment-methods");
    expect(publicMethodsRes.status).toBe(200);
    const publicJson = (await publicMethodsRes.json()) as {
      data: Array<{
        method: string;
        accountName: string;
        accountNumber: string;
        qrImageUrl?: string | null;
      }>;
    };
    const kpay = publicJson.data.find((m) => m.method === "KPAY");
    expect(kpay?.accountName).toBe("Kyaw Zin");
    expect(kpay?.accountNumber).toBe("09-444-555-666");
    expect(kpay?.qrImageUrl).toBe("http://localhost:4000/media/custom/kpay-qr.png");

    // KPay order in USD is rejected with 400
    const usdKpayRes = await app.request("/api/v1/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        offerId,
        quantity: 1,
        currency: "USD",
        paymentMethod: "KPAY",
        targetAccount: { player_id: "12345678", zone_id: "3005" },
        channel: "WEB",
        idempotencyKey: "api-kpay-usd-blocked",
      }),
    });
    expect(usdKpayRes.status).toBe(400);
  });
});
