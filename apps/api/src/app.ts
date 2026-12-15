import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Auth } from "@orinth/auth";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  getPlatformStatus,
  NotFoundError,
  SupplierIntegrationError,
  UnauthorizedError,
  ValidationError,
  type CatalogService,
  type CatalogSyncService,
  type MediaService,
  type OrderService,
  type WalletService,
} from "@orinth/core";
import type { Database } from "@orinth/db";
import type { ApiErrorResponse, ApiSuccessResponse } from "@orinth/types";
import { createBetterAuthSessionResolver, type SessionResolver } from "./middleware/auth";
import { createPublicMediaRouter } from "./routes/media";
import { createV1Router } from "./routes/v1";
import { createWebhooksRouter } from "./routes/webhooks";

export interface CreateAppOptions {
  db: Database;
  auth: Auth;
  corsOrigins: string[];
  telegramWebhookSecret?: string;
  catalogService: CatalogService;
  catalogSyncService: CatalogSyncService;
  mediaService?: MediaService;
  orderService?: OrderService;
  walletService?: WalletService;
  sessionResolver?: SessionResolver;
}

function mapDomainErrorStatus(error: DomainError): ContentfulStatusCode {
  if (error instanceof ValidationError) return 400;
  if (error instanceof UnauthorizedError) return 401;
  if (error instanceof ForbiddenError) return 403;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  if (error instanceof SupplierIntegrationError) return 502;
  return 400;
}

export function createApp(options: CreateAppOptions) {
  const app = new Hono();

  app.use("*", logger());
  app.use(
    "*",
    cors({
      origin: options.corsOrigins,
      credentials: true,
    }),
  );

  app.get("/health", (c) => {
    const status = getPlatformStatus();
    const body: ApiSuccessResponse<typeof status> = {
      ok: true,
      data: status,
    };
    return c.json(body, 200);
  });

  if (options.mediaService) {
    app.route("/media", createPublicMediaRouter(options.mediaService));
  }

  app.all("/api/auth/*", (c) => options.auth.handler(c.req.raw));

  const sessionResolver = options.sessionResolver ?? createBetterAuthSessionResolver(options.auth);

  app.route(
    "/api/v1",
    createV1Router({
      catalogService: options.catalogService,
      catalogSyncService: options.catalogSyncService,
      mediaService: options.mediaService,
      orderService: options.orderService,
      walletService: options.walletService,
      sessionResolver,
    }),
  );

  app.route(
    "/webhooks",
    createWebhooksRouter({ telegramWebhookSecret: options.telegramWebhookSecret }),
  );

  app.notFound((c) => {
    const body: ApiErrorResponse = {
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: `Route not found: ${c.req.method} ${c.req.path}`,
      },
    };
    return c.json(body, 404);
  });

  app.onError((error, c) => {
    if (error instanceof DomainError) {
      const status = mapDomainErrorStatus(error);
      const body: ApiErrorResponse = {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      };
      return c.json(body, status);
    }

    console.error("Unhandled API error:", error);
    const body: ApiErrorResponse = {
      ok: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      },
    };
    return c.json(body, 500);
  });

  return app;
}
