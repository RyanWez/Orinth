import { ValidationError } from "../errors";

export type AllowedImageMimeType = "image/jpeg" | "image/png" | "image/webp" | "image/avif";

export interface StoredObject {
  key: string;
  bytes: Uint8Array;
  contentType: string;
  size: number;
}

export interface PutObjectInput {
  key: string;
  bytes: Uint8Array;
  contentType: string;
  cacheControl?: string;
}

export interface PutObjectResult {
  key: string;
  url: string;
  contentType: string;
  size: number;
}

export interface MediaStorageProvider {
  readonly driver: "local" | "s3";
  putObject(input: PutObjectInput): Promise<PutObjectResult>;
  getObject?(key: string): Promise<StoredObject | null>;
  deleteObject(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}

export const SAFE_MEDIA_KEY_REGEX = /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9._-]*$/;
const MAX_MEDIA_KEY_LENGTH = 256;

export function isSafeMediaKey(key: string): boolean {
  if (!key || key.length > MAX_MEDIA_KEY_LENGTH) {
    return false;
  }
  if (
    key.startsWith("/") ||
    key.endsWith("/") ||
    key.includes("\\") ||
    key.includes("..") ||
    key.includes("//") ||
    key.includes("\0")
  ) {
    return false;
  }
  return SAFE_MEDIA_KEY_REGEX.test(key);
}

export function assertSafeMediaKey(key: string): string {
  if (!isSafeMediaKey(key)) {
    throw new ValidationError("Invalid media object key", { key });
  }
  return key;
}
