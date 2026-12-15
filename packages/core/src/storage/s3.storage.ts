import { createHash, createHmac } from "node:crypto";
import { DomainError } from "../errors";
import {
  assertSafeMediaKey,
  type MediaStorageProvider,
  type PutObjectInput,
  type PutObjectResult,
} from "./types";

export interface S3MediaStorageOptions {
  endpoint: string;
  region?: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
  fetchFn?: typeof fetch;
}

export interface SignAwsV4RequestInput {
  method: "PUT" | "DELETE" | "GET" | "HEAD";
  url: string;
  region: string;
  service?: string;
  accessKeyId: string;
  secretAccessKey: string;
  headers?: Record<string, string>;
  body?: Uint8Array;
  date?: Date;
}

export interface SignedAwsV4Headers {
  headers: Record<string, string>;
  amzDate: string;
  credentialScope: string;
  signedHeaders: string;
  canonicalRequest: string;
}

function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeCanonicalPath(pathname: string): string {
  if (!pathname || pathname === "/") {
    return "/";
  }
  return pathname
    .split("/")
    .map((segment) => encodeRfc3986(decodeURIComponent(segment)))
    .join("/");
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  const dateStamp = iso.slice(0, 10).replace(/-/g, "");
  const timeStamp = iso.slice(11, 19).replace(/:/g, "");
  return {
    amzDate: `${dateStamp}T${timeStamp}Z`,
    dateStamp,
  };
}

export function signAwsV4Request(input: SignAwsV4RequestInput): SignedAwsV4Headers {
  const parsed = new URL(input.url);
  const service = input.service ?? "s3";
  const now = input.date ?? new Date();
  const { amzDate, dateStamp } = formatAmzDate(now);
  const payloadHash = sha256Hex(input.body ?? new Uint8Array(0));

  const normalizedHeaders = new Map<string, string>();
  normalizedHeaders.set("host", parsed.host);
  normalizedHeaders.set("x-amz-content-sha256", payloadHash);
  normalizedHeaders.set("x-amz-date", amzDate);

  if (input.headers) {
    for (const [rawKey, rawValue] of Object.entries(input.headers)) {
      const lowerKey = rawKey.trim().toLowerCase();
      if (!lowerKey) continue;
      normalizedHeaders.set(lowerKey, rawValue.trim().replace(/\s+/g, " "));
    }
  }

  const sortedHeaderKeys = Array.from(normalizedHeaders.keys()).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((key) => `${key}:${normalizedHeaders.get(key) ?? ""}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const queryPairs: Array<[string, string]> = [];
  parsed.searchParams.forEach((value, key) => {
    queryPairs.push([encodeRfc3986(key), encodeRfc3986(value)]);
  });
  queryPairs.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
    return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
  });
  const canonicalQueryString = queryPairs.map(([k, v]) => `${k}=${v}`).join("&");

  const canonicalUri = encodeCanonicalPath(parsed.pathname);
  const canonicalRequest = [
    input.method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${input.region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${input.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, input.region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const outputHeaders: Record<string, string> = {};
  for (const key of sortedHeaderKeys) {
    if (key === "host") continue;
    outputHeaders[key] = normalizedHeaders.get(key) ?? "";
  }
  outputHeaders.authorization = authorization;

  return {
    headers: outputHeaders,
    amzDate,
    credentialScope,
    signedHeaders,
    canonicalRequest,
  };
}

export class S3MediaStorage implements MediaStorageProvider {
  public readonly driver = "s3" as const;
  private readonly endpoint: string;
  private readonly region: string;
  private readonly bucket: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly publicBaseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: S3MediaStorageOptions) {
    this.endpoint = options.endpoint.replace(/\/+$/, "");
    this.region = options.region ?? "auto";
    this.bucket = options.bucket;
    this.accessKeyId = options.accessKeyId;
    this.secretAccessKey = options.secretAccessKey;
    this.publicBaseUrl = options.publicBaseUrl.replace(/\/+$/, "");
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private buildObjectEndpointUrl(key: string): string {
    const safeKey = assertSafeMediaKey(key);
    const encodedKey = safeKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    return `${this.endpoint}/${encodeURIComponent(this.bucket)}/${encodedKey}`;
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const safeKey = assertSafeMediaKey(input.key);
    const objectUrl = this.buildObjectEndpointUrl(safeKey);
    const cacheControl = input.cacheControl ?? "public, max-age=31536000, immutable";

    const signed = signAwsV4Request({
      method: "PUT",
      url: objectUrl,
      region: this.region,
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
      headers: {
        "content-type": input.contentType,
        "cache-control": cacheControl,
      },
      body: input.bytes,
    });

    const bodyBytes = new Uint8Array(input.bytes);
    const response = await this.fetchFn(objectUrl, {
      method: "PUT",
      headers: signed.headers,
      body: bodyBytes,
    });

    if (!response.ok) {
      const responseText = await response.text().catch(() => "");
      throw new DomainError(
        "MEDIA_STORAGE_ERROR",
        `Failed to upload object to S3 storage (${response.status})`,
        {
          status: response.status,
          key: safeKey,
          responseText: responseText.slice(0, 300),
        },
      );
    }

    return {
      key: safeKey,
      url: this.getPublicUrl(safeKey),
      contentType: input.contentType,
      size: input.bytes.byteLength,
    };
  }

  async deleteObject(key: string): Promise<void> {
    const safeKey = assertSafeMediaKey(key);
    const objectUrl = this.buildObjectEndpointUrl(safeKey);

    const signed = signAwsV4Request({
      method: "DELETE",
      url: objectUrl,
      region: this.region,
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
    });

    const response = await this.fetchFn(objectUrl, {
      method: "DELETE",
      headers: signed.headers,
    });

    if (!response.ok && response.status !== 404) {
      const responseText = await response.text().catch(() => "");
      throw new DomainError(
        "MEDIA_STORAGE_ERROR",
        `Failed to delete object from S3 storage (${response.status})`,
        {
          status: response.status,
          key: safeKey,
          responseText: responseText.slice(0, 300),
        },
      );
    }
  }

  getPublicUrl(key: string): string {
    const safeKey = assertSafeMediaKey(key);
    return `${this.publicBaseUrl}/${safeKey}`;
  }
}
