import { Hono } from "hono";
import type { CatalogService, CatalogSyncService, MediaService } from "@orinth/core";
import type { ApiSuccessResponse } from "@orinth/types";
import type { SessionResolver } from "../middleware/auth";
import { createAdminCatalogRouter } from "./v1/admin/catalog";
import { createAdminMediaRouter } from "./v1/admin/media";
import { createPublicCatalogRouter } from "./v1/catalog";

export interface V1RouterDeps {
  catalogService: CatalogService;
  catalogSyncService: CatalogSyncService;
  mediaService?: MediaService;
  sessionResolver: SessionResolver;
}

export function createV1Router(deps: V1RouterDeps) {
  const router = new Hono();

  router.get("/meta", (c) => {
    const body: ApiSuccessResponse<{ service: string; version: string }> = {
      ok: true,
      data: {
        service: "orinth-api",
        version: "v1",
      },
    };
    return c.json(body, 200);
  });

  router.route("/catalog", createPublicCatalogRouter(deps.catalogService));

  if (deps.mediaService) {
    router.route(
      "/admin/media",
      createAdminMediaRouter({
        mediaService: deps.mediaService,
        sessionResolver: deps.sessionResolver,
      }),
    );
  }

  router.route(
    "/admin",
    createAdminCatalogRouter({
      catalogService: deps.catalogService,
      catalogSyncService: deps.catalogSyncService,
      sessionResolver: deps.sessionResolver,
    }),
  );

  return router;
}
