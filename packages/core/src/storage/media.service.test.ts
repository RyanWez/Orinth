import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { MockSupplierAdapter, SupplierRegistry, type SupplierAdapter } from "@orinth/suppliers";
import { afterEach, describe, expect, it } from "vitest";
import { ValidationError } from "../errors";
import { CatalogSyncService } from "../services/catalog-sync.service";
import { FakeCatalogRepository } from "../services/fake-catalog.repository";
import { LocalDiskMediaStorage } from "./local-disk.storage";
import { detectImageFormat, MAX_MEDIA_IMAGE_BYTES, MediaService } from "./media.service";
import { assertSafeMediaKey, isSafeMediaKey } from "./types";

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const AVIF_HEADER = new Uint8Array([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0x00, 0x00, 0x00, 0x00,
  0x6d, 0x69, 0x66, 0x31, 0x61, 0x76, 0x69, 0x66,
]);

describe("MediaService & LocalDiskMediaStorage", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  async function createLocalService(fetchFn?: typeof fetch) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "orinth-media-test-"));
    tempDirs.push(dir);
    const storage = new LocalDiskMediaStorage({
      rootDir: dir,
      publicBaseUrl: "https://cdn.orinth.example/media",
    });
    const service = new MediaService({
      storage,
      publicBaseUrl: "https://cdn.orinth.example/media",
      fetchFn,
    });
    return { dir, storage, service };
  }

  it("detects PNG, JPEG, WebP, and AVIF magic bytes and rejects spoofed or oversized payloads", async () => {
    expect(detectImageFormat(PNG_HEADER)?.mimeType).toBe("image/png");
    expect(detectImageFormat(JPEG_HEADER)?.mimeType).toBe("image/jpeg");
    expect(detectImageFormat(WEBP_HEADER)?.mimeType).toBe("image/webp");
    expect(detectImageFormat(AVIF_HEADER)?.mimeType).toBe("image/avif");

    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const textBytes = new TextEncoder().encode("not really a png");
    expect(detectImageFormat(svgBytes)).toBeNull();
    expect(detectImageFormat(textBytes)).toBeNull();

    const { service } = await createLocalService();
    await expect(
      service.uploadImage({ bytes: textBytes, folder: "custom", filenameHint: "spoof.png" }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      service.uploadImage({ bytes: new Uint8Array(0), folder: "custom" }),
    ).rejects.toBeInstanceOf(ValidationError);

    const oversized = new Uint8Array(MAX_MEDIA_IMAGE_BYTES + 1);
    oversized.set(PNG_HEADER, 0);
    await expect(
      service.uploadImage({ bytes: oversized, folder: "custom" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("blocks unsafe keys and path-traversal attempts", async () => {
    expect(isSafeMediaKey("games/mlbb-global-1234abcd.png")).toBe(true);
    expect(isSafeMediaKey("../etc/passwd")).toBe(false);
    expect(isSafeMediaKey("games/../../secret.png")).toBe(false);
    expect(isSafeMediaKey("/leading-slash.png")).toBe(false);
    expect(isSafeMediaKey("games\\windows.png")).toBe(false);
    expect(isSafeMediaKey("games/a..b.png")).toBe(false);
    expect(isSafeMediaKey("games/UPPER.png")).toBe(false);

    expect(() => assertSafeMediaKey("../secret.png")).toThrow(ValidationError);
  });

  it("writes, reads, and deletes objects on LocalDiskMediaStorage", async () => {
    const { storage, service } = await createLocalService();
    const result = await service.uploadImage({
      bytes: WEBP_HEADER,
      folder: "games",
      filenameHint: "Mobile Legends",
    });

    expect(result.key).toMatch(/^games\/mobile-legends-[a-f0-9]{16}\.webp$/);
    expect(result.url).toBe(`https://cdn.orinth.example/media/${result.key}`);
    expect(result.contentType).toBe("image/webp");
    expect(result.size).toBe(WEBP_HEADER.byteLength);

    const loaded = await service.getObject(result.key);
    expect(loaded).not.toBeNull();
    expect(loaded?.contentType).toBe("image/webp");
    expect(loaded?.bytes).toEqual(WEBP_HEADER);

    await storage.deleteObject(result.key);
    expect(await service.getObject(result.key)).toBeNull();
  });

  it("mirrors valid remote images and rejects SSRF, invalid content, or oversized streams", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("redirect-to-local.png")) {
        return new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/secret.png" },
        });
      }
      if (url.includes("redirect-to-valid.png")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://cdn.supplier.example/valid-cover.png" },
        });
      }
      if (url.includes("valid-cover.png")) {
        return new Response(PNG_HEADER, {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      }
      if (url.includes("oversized.png")) {
        return new Response(new Uint8Array(MAX_MEDIA_IMAGE_BYTES + 10), {
          status: 200,
          headers: { "content-length": String(MAX_MEDIA_IMAGE_BYTES + 10) },
        });
      }
      return new Response("<html>not an image</html>", {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    };

    const { service } = await createLocalService(mockFetch);

    const mirrored = await service.mirrorRemoteImage({
      remoteUrl: "https://cdn.supplier.example/valid-cover.png",
      folder: "games",
      filenameHint: "mlbb",
    });
    expect(mirrored.url.startsWith("https://cdn.orinth.example/media/games/mlbb-")).toBe(true);

    await expect(
      service.mirrorRemoteImage({ remoteUrl: "http://127.0.0.1:8080/internal.png" }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      service.mirrorRemoteImage({ remoteUrl: "https://cdn.supplier.example/oversized.png" }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      service.mirrorRemoteImage({ remoteUrl: "https://cdn.supplier.example/spoof.png" }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      service.mirrorRemoteImage({
        remoteUrl: "https://cdn.supplier.example/redirect-to-local.png",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const redirected = await service.mirrorRemoteImage({
      remoteUrl: "https://cdn.supplier.example/redirect-to-valid.png",
      folder: "custom",
      filenameHint: "redirected",
    });
    expect(redirected.url.startsWith("https://cdn.orinth.example/media/custom/redirected-")).toBe(
      true,
    );
  });

  it("mirrors supplier covers in CatalogSyncService and never persists raw supplier URLs on failure", async () => {
    let shouldFailRemote = false;
    const mockFetch: typeof fetch = async () => {
      if (shouldFailRemote) {
        return new Response("upstream error", { status: 502 });
      }
      return new Response(JPEG_HEADER, { status: 200 });
    };

    const { service } = await createLocalService(mockFetch);
    const repo = new FakeCatalogRepository();
    const baseMock = new MockSupplierAdapter();

    const supplierAdapter: SupplierAdapter = {
      ...baseMock,
      code: "resellcodes",
      name: "ReSellCodes",
      checkHealth: () => baseMock.checkHealth(),
      getAccountBalance: () => baseMock.getAccountBalance(),
      submitFulfillment: (req) => baseMock.submitFulfillment(req),
      getFulfillmentStatus: (id) => baseMock.getFulfillmentStatus(id),
      verifyWebhookSignature: (p, s) => baseMock.verifyWebhookSignature(p, s),
      async listCatalogCategories() {
        return [
          {
            externalCategoryId: "mlbb_global",
            brand: "Mobile Legends",
            name: "Mobile Legends (Global)",
            region: "GLOBAL",
            deliveryMode: "INSTANT",
            productType: "GAME_TOPUP",
            imageUrl: "https://resell.codes/api/media/mlbb.jpg",
            note: null,
          },
          {
            externalCategoryId: "pubg_global",
            brand: "PUBG Mobile",
            name: "PUBG Mobile (Global)",
            region: "GLOBAL",
            deliveryMode: "INSTANT",
            productType: "GAME_TOPUP",
            imageUrl: "https://resell.codes/api/media/pubg.jpg",
            note: null,
          },
        ];
      },
      async getCategoryOffers(id) {
        const base = await baseMock.getCategoryOffers(
          id === "pubg_global" ? "pubg_mobile_global" : id,
        );
        return {
          ...base,
          externalCategoryId: id,
          imageUrl: `https://resell.codes/api/media/${id}.jpg`,
        };
      },
    };

    const syncService = new CatalogSyncService({
      repo,
      suppliers: new SupplierRegistry().register(supplierAdapter),
      mediaService: service,
    });

    await syncService.syncCatalog({
      supplierCode: "resellcodes",
      scope: "BRANDS",
      triggeredBy: "ADMIN",
    });

    const mlbb = await repo.getProductByExternalCategory("resellcodes", "mlbb_global");
    expect(mlbb?.imageUrl).toMatch(/^https:\/\/cdn\.orinth\.example\/media\/games\/.*\.jpg$/);
    expect(mlbb?.imageUrl).not.toContain("resell.codes");
    expect(mlbb?.imageUrl).not.toContain("resellcodes");

    // Simulate failed remote cover fetch on next offer sync: must keep existing own URL and NEVER store resell.codes
    shouldFailRemote = true;
    await syncService.syncCatalog({
      supplierCode: "resellcodes",
      scope: "CATEGORY_OFFERS",
      externalCategoryId: "mlbb_global",
      triggeredBy: "ADMIN",
    });
    const mlbbAfterFail = await repo.getProductByExternalCategory("resellcodes", "mlbb_global");
    expect(mlbbAfterFail?.imageUrl).toBe(mlbb?.imageUrl);

    // New category whose cover mirror fails must store null instead of raw resell.codes URL
    await syncService.syncCatalog({
      supplierCode: "resellcodes",
      scope: "CATEGORY_OFFERS",
      externalCategoryId: "hok_global",
      triggeredBy: "ADMIN",
    });
    const hokAfterFail = await repo.getProductByExternalCategory("resellcodes", "hok_global");
    expect(hokAfterFail?.imageUrl).toBeNull();
  });
});
