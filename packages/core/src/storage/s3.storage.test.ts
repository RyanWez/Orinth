import { describe, expect, it, vi } from "vitest";
import { DomainError } from "../errors";
import { S3MediaStorage, signAwsV4Request } from "./s3.storage";

describe("S3MediaStorage & AWS SigV4 signing", () => {
  it("generates valid AWS4-HMAC-SHA256 signature headers", () => {
    const body = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const signed = signAwsV4Request({
      method: "PUT",
      url: "https://acct123.r2.cloudflarestorage.com/orinth-media/games/mlbb.png",
      region: "auto",
      accessKeyId: "AKIA_TEST_KEY",
      secretAccessKey: "TEST_SECRET_KEY_12345",
      headers: {
        "content-type": "image/png",
        "cache-control": "public, max-age=31536000, immutable",
      },
      body,
      date: new Date("2026-12-15T01:23:45.000Z"),
    });

    expect(signed.amzDate).toBe("20261215T012345Z");
    expect(signed.credentialScope).toBe("20261215/auto/s3/aws4_request");
    expect(signed.signedHeaders).toBe(
      "cache-control;content-type;host;x-amz-content-sha256;x-amz-date",
    );
    expect(signed.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIA_TEST_KEY\/20261215\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/,
    );
    expect(signed.headers["x-amz-date"]).toBe("20261215T012345Z");
    expect(signed.headers["x-amz-content-sha256"]).toMatch(/^[a-f0-9]{64}$/);
  });

  it("uploads objects to R2/S3 via signed PUT and builds CDN public URL", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));

    const storage = new S3MediaStorage({
      endpoint: "https://acct123.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "orinth-media",
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      publicBaseUrl: "https://cdn.orinth.com/",
      fetchFn: fetchMock,
    });

    const bytes = new Uint8Array([1, 2, 3, 4]);
    const result = await storage.putObject({
      key: "games/mlbb-1234.png",
      bytes,
      contentType: "image/png",
    });

    expect(result).toEqual({
      key: "games/mlbb-1234.png",
      url: "https://cdn.orinth.com/games/mlbb-1234.png",
      contentType: "image/png",
      size: 4,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0]!;
    expect(requestUrl).toBe(
      "https://acct123.r2.cloudflarestorage.com/orinth-media/games/mlbb-1234.png",
    );
    expect(requestInit?.method).toBe("PUT");
    const headers = requestInit?.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("image/png");
    expect(headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(headers.authorization).toContain("AWS4-HMAC-SHA256");
  });

  it("handles DELETE 404 idempotently and throws MEDIA_STORAGE_ERROR on upstream failures", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response("AccessDenied", { status: 403 }));

    const storage = new S3MediaStorage({
      endpoint: "https://acct123.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "orinth-media",
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      publicBaseUrl: "https://cdn.orinth.com",
      fetchFn: fetchMock,
    });

    await expect(storage.deleteObject("games/missing.png")).resolves.toBeUndefined();
    await expect(
      storage.putObject({
        key: "games/fail.png",
        bytes: new Uint8Array([1, 2]),
        contentType: "image/png",
      }),
    ).rejects.toBeInstanceOf(DomainError);
  });
});
