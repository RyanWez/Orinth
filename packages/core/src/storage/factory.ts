import { LocalDiskMediaStorage } from "./local-disk.storage";
import { S3MediaStorage } from "./s3.storage";
import type { MediaStorageProvider } from "./types";

export type CreateMediaStorageConfig =
  | {
      driver: "local";
      localDir: string;
      publicBaseUrl: string;
    }
  | {
      driver: "s3";
      endpoint: string;
      region?: string;
      bucket: string;
      accessKeyId: string;
      secretAccessKey: string;
      publicBaseUrl: string;
      fetchFn?: typeof fetch;
    };

export function createMediaStorage(config: CreateMediaStorageConfig): MediaStorageProvider {
  if (config.driver === "local") {
    return new LocalDiskMediaStorage({
      rootDir: config.localDir,
      publicBaseUrl: config.publicBaseUrl,
    });
  }

  return new S3MediaStorage({
    endpoint: config.endpoint,
    region: config.region,
    bucket: config.bucket,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    publicBaseUrl: config.publicBaseUrl,
    fetchFn: config.fetchFn,
  });
}
