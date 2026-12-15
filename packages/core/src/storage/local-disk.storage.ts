import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ValidationError } from "../errors";
import {
  assertSafeMediaKey,
  isSafeMediaKey,
  type MediaStorageProvider,
  type PutObjectInput,
  type PutObjectResult,
  type StoredObject,
} from "./types";

export interface LocalDiskMediaStorageOptions {
  rootDir: string;
  publicBaseUrl: string;
}

function inferContentTypeFromKey(key: string): string {
  const ext = path.posix.extname(key).toLowerCase();
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".avif":
      return "image/avif";
    default:
      return "application/octet-stream";
  }
}

export class LocalDiskMediaStorage implements MediaStorageProvider {
  public readonly driver = "local" as const;
  private readonly rootDir: string;
  private readonly publicBaseUrl: string;

  constructor(options: LocalDiskMediaStorageOptions) {
    this.rootDir = path.resolve(options.rootDir);
    this.publicBaseUrl = options.publicBaseUrl.replace(/\/+$/, "");
  }

  private resolveSafePath(key: string): string {
    const safeKey = assertSafeMediaKey(key);
    const resolved = path.resolve(this.rootDir, safeKey);
    const expectedPrefix = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (!resolved.startsWith(expectedPrefix)) {
      throw new ValidationError("Media key resolves outside storage root", { key });
    }

    return resolved;
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const safeKey = assertSafeMediaKey(input.key);
    const targetPath = this.resolveSafePath(safeKey);
    const dirPath = path.dirname(targetPath);

    await mkdir(dirPath, { recursive: true });

    const tempPath = path.join(dirPath, `.tmp-${process.pid}-${randomUUID()}`);
    try {
      await writeFile(tempPath, input.bytes);
      await rename(tempPath, targetPath);
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => undefined);
      throw error;
    }

    return {
      key: safeKey,
      url: this.getPublicUrl(safeKey),
      contentType: input.contentType,
      size: input.bytes.byteLength,
    };
  }

  async getObject(key: string): Promise<StoredObject | null> {
    if (!isSafeMediaKey(key)) {
      return null;
    }

    const targetPath = this.resolveSafePath(key);
    try {
      const data = await readFile(targetPath);
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      return {
        key,
        bytes,
        contentType: inferContentTypeFromKey(key),
        size: bytes.byteLength,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    await rm(targetPath, { force: true });
  }

  getPublicUrl(key: string): string {
    const safeKey = assertSafeMediaKey(key);
    return `${this.publicBaseUrl}/${safeKey}`;
  }
}
