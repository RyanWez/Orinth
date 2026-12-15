import { MAX_MEDIA_IMAGE_BYTES } from "@orinth/core";
import { describe, expect, it } from "vitest";
import { createTestApp } from "../test/test-app";

const VALID_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
const VALID_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe("Admin & Public Media Routes", () => {
  it("enforces RBAC (401/403) and rejects invalid or oversized uploads (400)", async () => {
    const { app } = createTestApp();

    const validForm = new FormData();
    validForm.append("file", new File([VALID_PNG], "cover.png", { type: "image/png" }));

    const unauth = await app.request("/api/v1/admin/media/upload", {
      method: "POST",
      body: validForm,
    });
    expect(unauth.status).toBe(401);

    const customerForm = new FormData();
    customerForm.append("file", new File([VALID_PNG], "cover.png", { type: "image/png" }));
    const customer = await app.request("/api/v1/admin/media/upload", {
      method: "POST",
      headers: { "x-test-role": "CUSTOMER" },
      body: customerForm,
    });
    expect(customer.status).toBe(403);

    // Spoofed PNG (actually plain text)
    const spoofForm = new FormData();
    spoofForm.append("file", new File(["hello world"], "fake.png", { type: "image/png" }));
    const spoofRes = await app.request("/api/v1/admin/media/upload", {
      method: "POST",
      headers: { "x-test-role": "ADMIN" },
      body: spoofForm,
    });
    expect(spoofRes.status).toBe(400);

    // Oversized (> 5MB)
    const bigBytes = new Uint8Array(MAX_MEDIA_IMAGE_BYTES + 1);
    bigBytes.set(VALID_PNG, 0);
    const bigForm = new FormData();
    bigForm.append("file", new File([bigBytes], "huge.png", { type: "image/png" }));
    const bigRes = await app.request("/api/v1/admin/media/upload", {
      method: "POST",
      headers: { "x-test-role": "ADMIN" },
      body: bigForm,
    });
    expect(bigRes.status).toBe(400);

    // Disallowed folder
    const badFolderForm = new FormData();
    badFolderForm.append("file", new File([VALID_PNG], "cover.png", { type: "image/png" }));
    badFolderForm.append("folder", "../../etc");
    const badFolderRes = await app.request("/api/v1/admin/media/upload", {
      method: "POST",
      headers: { "x-test-role": "ADMIN" },
      body: badFolderForm,
    });
    expect(badFolderRes.status).toBe(400);
  });

  it("uploads white-label images and serves them with immutable cache headers while blocking traversal", async () => {
    const { app } = createTestApp();

    const form = new FormData();
    form.append("file", new File([VALID_WEBP], "mlbb-cover.webp", { type: "image/webp" }));
    form.append("folder", "games");

    const uploadRes = await app.request("/api/v1/admin/media/upload", {
      method: "POST",
      headers: { "x-test-role": "STAFF" },
      body: form,
    });
    expect(uploadRes.status).toBe(200);
    const uploadJson = (await uploadRes.json()) as {
      ok: boolean;
      data: { key: string; url: string; contentType: string; size: number };
    };
    expect(uploadJson.ok).toBe(true);
    expect(uploadJson.data.key).toMatch(/^games\/mlbb-cover-[a-f0-9]{16}\.webp$/);
    expect(uploadJson.data.contentType).toBe("image/webp");
    expect(uploadJson.data.size).toBe(VALID_WEBP.byteLength);

    const mediaRes = await app.request(`/media/${uploadJson.data.key}`);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get("content-type")).toBe("image/webp");
    expect(mediaRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(mediaRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(mediaRes.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    const servedBytes = new Uint8Array(await mediaRes.arrayBuffer());
    expect(servedBytes).toEqual(VALID_WEBP);

    // Missing file and path traversal attempts must return 404
    expect((await app.request("/media/games/does-not-exist.png")).status).toBe(404);
    expect((await app.request("/media/../secret")).status).toBe(404);
    expect((await app.request("/media/%2e%2e/secret")).status).toBe(404);
    expect((await app.request("/media/games/../../secret.png")).status).toBe(404);
  });

  it("imports remote white-label cover URLs safely (RBAC, SSRF guard, and mirror serve)", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("mlbb-hero.png")) {
        return new Response(VALID_PNG, {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      }
      return new Response("not found", { status: 404 });
    };

    const { app } = createTestApp({ mediaFetchFn: mockFetch });

    // Unauthenticated rejected
    expect(
      (
        await app.request("/api/v1/admin/media/import-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url: "https://cdn.example.com/mlbb-hero.png" }),
        })
      ).status,
    ).toBe(401);

    // CUSTOMER rejected
    expect(
      (
        await app.request("/api/v1/admin/media/import-url", {
          method: "POST",
          headers: { "content-type": "application/json", "x-test-role": "CUSTOMER" },
          body: JSON.stringify({ url: "https://cdn.example.com/mlbb-hero.png" }),
        })
      ).status,
    ).toBe(403);

    // SSRF localhost rejected
    expect(
      (
        await app.request("/api/v1/admin/media/import-url", {
          method: "POST",
          headers: { "content-type": "application/json", "x-test-role": "ADMIN" },
          body: JSON.stringify({ url: "http://127.0.0.1/secret.png" }),
        })
      ).status,
    ).toBe(400);

    // Invalid URL rejected
    expect(
      (
        await app.request("/api/v1/admin/media/import-url", {
          method: "POST",
          headers: { "content-type": "application/json", "x-test-role": "ADMIN" },
          body: JSON.stringify({ url: "not-a-url" }),
        })
      ).status,
    ).toBe(400);

    // Valid remote image mirrors into Orinth white-label storage and serves cleanly
    const importRes = await app.request("/api/v1/admin/media/import-url", {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-role": "ADMIN" },
      body: JSON.stringify({
        url: "https://cdn.example.com/mlbb-hero.png",
        folder: "custom",
        filenameHint: "mlbb-custom",
      }),
    });
    expect(importRes.status).toBe(200);
    const importJson = (await importRes.json()) as {
      ok: boolean;
      data: { key: string; url: string; contentType: string; size: number };
    };
    expect(importJson.ok).toBe(true);
    expect(importJson.data.key).toMatch(/^custom\/mlbb-custom-[a-f0-9]{16}\.png$/);
    expect(importJson.data.contentType).toBe("image/png");

    const servedRes = await app.request(`/media/${importJson.data.key}`);
    expect(servedRes.status).toBe(200);
    expect(new Uint8Array(await servedRes.arrayBuffer())).toEqual(VALID_PNG);
  });
});
