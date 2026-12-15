import { createHash } from "node:crypto";
import { ValidationError } from "../errors";
import { slugify } from "../utils/slug";
import type {
  AllowedImageMimeType,
  MediaStorageProvider,
  PutObjectResult,
  StoredObject,
} from "./types";

export const MAX_MEDIA_IMAGE_BYTES = 5 * 1024 * 1024;
const SAFE_FOLDER_REGEX = /^[a-z0-9][a-z0-9_-]{0,31}$/;

export interface DetectedImageFormat {
  mimeType: AllowedImageMimeType;
  extension: "jpg" | "png" | "webp" | "avif";
}

export interface UploadImageInput {
  bytes: Uint8Array;
  folder?: string;
  filenameHint?: string;
}

export interface MirrorRemoteImageInput {
  remoteUrl: string;
  folder?: string;
  filenameHint?: string;
}

export interface MediaServiceOptions {
  storage: MediaStorageProvider;
  publicBaseUrl: string;
  maxBytes?: number;
  remoteTimeoutMs?: number;
  fetchFn?: typeof fetch;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.byteLength < start + length) {
    return "";
  }
  let out = "";
  for (let i = 0; i < length; i += 1) {
    const code = bytes[start + i];
    if (code === undefined) return "";
    out += String.fromCharCode(code);
  }
  return out;
}

function readUint32BE(bytes: Uint8Array, offset: number): number | null {
  if (bytes.byteLength < offset + 4) {
    return null;
  }
  const b0 = bytes[offset];
  const b1 = bytes[offset + 1];
  const b2 = bytes[offset + 2];
  const b3 = bytes[offset + 3];
  if (b0 === undefined || b1 === undefined || b2 === undefined || b3 === undefined) {
    return null;
  }
  return ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

/**
 * Inspects actual file magic bytes only (ignoring Content-Type headers and file extensions).
 */
export function detectImageFormat(bytes: Uint8Array): DetectedImageFormat | null {
  // JPEG: FF D8 FF
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  // AVIF: ISO BMFF ftyp box with major or compatible brand "avif" or "avis"
  if (bytes.byteLength >= 12 && readAscii(bytes, 4, 4) === "ftyp") {
    const rawBoxSize = readUint32BE(bytes, 0);
    const boxEnd =
      rawBoxSize !== null && rawBoxSize >= 12
        ? Math.min(rawBoxSize, bytes.byteLength)
        : bytes.byteLength;

    const majorBrand = readAscii(bytes, 8, 4);
    if (majorBrand === "avif" || majorBrand === "avis") {
      return { mimeType: "image/avif", extension: "avif" };
    }

    for (let offset = 16; offset + 4 <= boxEnd; offset += 4) {
      const brand = readAscii(bytes, offset, 4);
      if (brand === "avif" || brand === "avis") {
        return { mimeType: "image/avif", extension: "avif" };
      }
    }
  }

  return null;
}

function isBlockedRemoteHostname(rawHostname: string): boolean {
  const hostname = rawHostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "::"
  ) {
    return true;
  }

  // IPv6 ULA (fc00::/7) and link-local (fe80::/10)
  if (
    hostname.startsWith("fc") ||
    hostname.startsWith("fd") ||
    hostname.startsWith("fe8") ||
    hostname.startsWith("fe9") ||
    hostname.startsWith("fea") ||
    hostname.startsWith("feb")
  ) {
    return hostname.includes(":");
  }

  const ipv4Parts = hostname.split(".");
  if (ipv4Parts.length === 4 && ipv4Parts.every((part) => /^\d{1,3}$/.test(part))) {
    const nums = ipv4Parts.map((part) => Number(part));
    const a = nums[0];
    const b = nums[1];
    if (a === undefined || b === undefined || nums.some((n) => n > 255)) {
      return true;
    }

    if (a === 0 || a === 10 || a === 127) {
      return true;
    }
    if (a === 169 && b === 254) {
      return true;
    }
    if (a === 192 && b === 168) {
      return true;
    }
    if (a === 172 && b >= 16 && b <= 31) {
      return true;
    }
    if (a === 100 && b >= 64 && b <= 127) {
      return true;
    }
  }

  return false;
}

function assertValidRemoteImageUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ValidationError("Invalid remote image URL", { remoteUrl: rawUrl });
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError("Remote image URL must use HTTP or HTTPS", {
      protocol: parsed.protocol,
    });
  }

  if (isBlockedRemoteHostname(parsed.hostname)) {
    throw new ValidationError("Remote image host is not allowed", {
      hostname: parsed.hostname,
    });
  }

  return parsed;
}

async function readStreamWithLimit(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new ValidationError(`Remote image exceeds maximum size of ${maxBytes} bytes`);
    }
    return new Uint8Array(buffer);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ValidationError(`Remote image exceeds maximum size of ${maxBytes} bytes`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

export class MediaService {
  private readonly storage: MediaStorageProvider;
  private readonly publicBaseUrl: string;
  private readonly maxBytes: number;
  private readonly remoteTimeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: MediaServiceOptions) {
    this.storage = options.storage;
    this.publicBaseUrl = options.publicBaseUrl.replace(/\/+$/, "");
    this.maxBytes = options.maxBytes ?? MAX_MEDIA_IMAGE_BYTES;
    this.remoteTimeoutMs = options.remoteTimeoutMs ?? 10_000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  isOwnPublicUrl(url: string | null | undefined): boolean {
    if (!url) return false;
    return url.startsWith(`${this.publicBaseUrl}/`);
  }

  async uploadImage(input: UploadImageInput): Promise<PutObjectResult> {
    const folder = (input.folder ?? "custom").trim().toLowerCase();
    if (!SAFE_FOLDER_REGEX.test(folder)) {
      throw new ValidationError("Invalid media folder name", { folder });
    }

    if (input.bytes.byteLength === 0) {
      throw new ValidationError("Image file cannot be empty");
    }

    if (input.bytes.byteLength > this.maxBytes) {
      throw new ValidationError(
        `Image size (${input.bytes.byteLength} bytes) exceeds limit of ${this.maxBytes} bytes`,
        { size: input.bytes.byteLength, maxBytes: this.maxBytes },
      );
    }

    const format = detectImageFormat(input.bytes);
    if (!format) {
      throw new ValidationError(
        "Unsupported or corrupted image file. Allowed: PNG, JPEG, WebP, AVIF",
      );
    }

    const hashHex = createHash("sha256").update(input.bytes).digest("hex").slice(0, 16);
    const hintSlug = input.filenameHint ? slugify(input.filenameHint).slice(0, 48) : "";
    const fileStem = hintSlug ? `${hintSlug}-${hashHex}` : hashHex;
    const key = `${folder}/${fileStem}.${format.extension}`;

    return this.storage.putObject({
      key,
      bytes: input.bytes,
      contentType: format.mimeType,
      cacheControl: "public, max-age=31536000, immutable",
    });
  }

  async mirrorRemoteImage(input: MirrorRemoteImageInput): Promise<PutObjectResult> {
    const MAX_REDIRECTS = 3;
    let currentUrl = assertValidRemoteImageUrl(input.remoteUrl);
    let response: Response | null = null;

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      const candidate = await this.fetchFn(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(this.remoteTimeoutMs),
      });

      if (
        candidate.status === 301 ||
        candidate.status === 302 ||
        candidate.status === 303 ||
        candidate.status === 307 ||
        candidate.status === 308
      ) {
        const location = candidate.headers.get("location");
        await candidate.body?.cancel().catch(() => undefined);
        if (!location) {
          throw new ValidationError("Remote image redirect missing location header", {
            status: candidate.status,
          });
        }
        if (redirectCount === MAX_REDIRECTS) {
          throw new ValidationError("Remote image exceeded maximum redirect limit");
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          throw new ValidationError("Invalid redirect target URL", { location });
        }
        currentUrl = assertValidRemoteImageUrl(nextUrl.toString());
        continue;
      }

      response = candidate;
      break;
    }

    if (!response) {
      throw new ValidationError("Remote image request did not return a response");
    }

    if (!response.ok) {
      throw new ValidationError(`Remote image request failed with status ${response.status}`, {
        status: response.status,
      });
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > this.maxBytes) {
        throw new ValidationError(
          `Remote image Content-Length (${contentLength}) exceeds limit of ${this.maxBytes} bytes`,
        );
      }
    }

    const bytes = await readStreamWithLimit(response, this.maxBytes);
    return this.uploadImage({
      bytes,
      folder: input.folder ?? "games",
      filenameHint: input.filenameHint,
    });
  }

  async getObject(key: string): Promise<StoredObject | null> {
    if (!this.storage.getObject) {
      return null;
    }
    return this.storage.getObject(key);
  }
}
