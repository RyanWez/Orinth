import { Hono } from "hono";
import { isSafeMediaKey, type MediaService } from "@orinth/core";
import type { ApiErrorResponse } from "@orinth/types";

function extractRawPathname(rawUrl: string): string {
  const withoutOrigin = rawUrl.replace(/^[a-zA-Z][a-zA-Z\d+.-]*:\/\/[^/?#]*/, "");
  const queryOrHashIdx = withoutOrigin.search(/[?#]/);
  return queryOrHashIdx === -1 ? withoutOrigin : withoutOrigin.slice(0, queryOrHashIdx);
}

function hasUnsafePathToken(rawPath: string): boolean {
  const lowered = rawPath.toLowerCase();
  return (
    lowered.includes("..") ||
    lowered.includes("\\") ||
    lowered.includes("%2e") ||
    lowered.includes("%2f") ||
    lowered.includes("%5c") ||
    lowered.includes("\0")
  );
}

function extractMediaKey(pathname: string): string {
  if (pathname.startsWith("/media/")) {
    return pathname.slice("/media/".length);
  }
  return pathname.replace(/^\/+/, "");
}

function notFoundJson(message: string): ApiErrorResponse {
  return {
    ok: false,
    error: {
      code: "NOT_FOUND",
      message,
    },
  };
}

export function createPublicMediaRouter(mediaService: MediaService) {
  const router = new Hono();

  router.get("/*", async (c) => {
    const rawPathname = extractRawPathname(c.req.url);
    if (hasUnsafePathToken(rawPathname) || hasUnsafePathToken(c.req.path)) {
      return c.json(notFoundJson("Media object not found"), 404);
    }

    const candidateKey = extractMediaKey(c.req.path);
    if (!isSafeMediaKey(candidateKey)) {
      return c.json(notFoundJson("Media object not found"), 404);
    }

    const stored = await mediaService.getObject(candidateKey);
    if (!stored) {
      return c.json(notFoundJson("Media object not found"), 404);
    }

    const body = new Uint8Array(stored.bytes);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": stored.contentType,
        "Content-Length": String(stored.size),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "cross-origin",
      },
    });
  });

  return router;
}
