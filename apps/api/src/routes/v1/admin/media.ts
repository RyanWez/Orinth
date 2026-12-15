import path from "node:path";
import { Hono } from "hono";
import { MAX_MEDIA_IMAGE_BYTES, ValidationError, type MediaService } from "@orinth/core";
import {
  ImportRemoteMediaBodySchema,
  type ApiSuccessResponse,
  type MediaUploadResponseDto,
} from "@orinth/types";
import { zValidate } from "../../../lib/validate";
import { requireRoles, type AuthEnv, type SessionResolver } from "../../../middleware/auth";

const ALLOWED_UPLOAD_FOLDERS = new Set(["games", "custom", "slips"]);

export interface AdminMediaRouterDeps {
  mediaService: MediaService;
  sessionResolver: SessionResolver;
}

function isFileLike(value: unknown): value is Blob & { name?: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Blob).arrayBuffer === "function" &&
    typeof (value as Blob).size === "number"
  );
}

function extractFilenameHint(rawName: unknown): string | undefined {
  if (typeof rawName !== "string" || !rawName.trim()) {
    return undefined;
  }
  const base = path.posix.basename(rawName.replace(/\\/g, "/"));
  const ext = path.posix.extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  return stem.trim() || undefined;
}

export function createAdminMediaRouter(deps: AdminMediaRouterDeps) {
  const router = new Hono<AuthEnv>();

  router.use("*", requireRoles(deps.sessionResolver, ["ADMIN", "STAFF"]));

  router.post("/upload", async (c) => {
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      throw new ValidationError("Request body must be multipart/form-data");
    }

    const fileEntry = formData.get("file");
    if (!isFileLike(fileEntry)) {
      throw new ValidationError('Form field "file" is required and must be an image file');
    }

    if (fileEntry.size <= 0) {
      throw new ValidationError("Image file cannot be empty");
    }

    if (fileEntry.size > MAX_MEDIA_IMAGE_BYTES) {
      throw new ValidationError(
        `Image size (${fileEntry.size} bytes) exceeds limit of ${MAX_MEDIA_IMAGE_BYTES} bytes`,
        { size: fileEntry.size, maxBytes: MAX_MEDIA_IMAGE_BYTES },
      );
    }

    const folderEntry = formData.get("folder");
    const folder =
      typeof folderEntry === "string" && folderEntry.trim().length > 0
        ? folderEntry.trim().toLowerCase()
        : "custom";

    if (!ALLOWED_UPLOAD_FOLDERS.has(folder)) {
      throw new ValidationError("Unsupported upload folder", {
        folder,
        allowed: Array.from(ALLOWED_UPLOAD_FOLDERS),
      });
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const filenameHint = extractFilenameHint(fileEntry.name);

    const uploaded = await deps.mediaService.uploadImage({
      bytes,
      folder,
      filenameHint,
    });

    const body: ApiSuccessResponse<MediaUploadResponseDto> = {
      ok: true,
      data: {
        key: uploaded.key,
        url: uploaded.url,
        contentType: uploaded.contentType,
        size: uploaded.size,
      },
    };
    return c.json(body, 200);
  });

  router.post("/import-url", zValidate("json", ImportRemoteMediaBodySchema), async (c) => {
    const body = c.req.valid("json");
    const imported = await deps.mediaService.mirrorRemoteImage({
      remoteUrl: body.url,
      folder: body.folder,
      filenameHint: body.filenameHint,
    });

    const response: ApiSuccessResponse<MediaUploadResponseDto> = {
      ok: true,
      data: {
        key: imported.key,
        url: imported.url,
        contentType: imported.contentType,
        size: imported.size,
      },
    };
    return c.json(response, 200);
  });

  return router;
}
