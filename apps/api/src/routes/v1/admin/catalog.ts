import { Hono } from "hono";
import { z } from "zod";
import type { CatalogService, CatalogSyncService } from "@orinth/core";
import {
  BulkUpdateOfferVisibilityBodySchema,
  ListAdminProductsQuerySchema,
  TriggerSupplierSyncBodySchema,
  UpdateAdminOfferBodySchema,
  UpdateAdminProductBodySchema,
  UpsertExchangeRateBodySchema,
  type AdminOfferDto,
  type AdminProductDto,
  type ApiSuccessResponse,
  type ExchangeRateDto,
  type PaginatedResponse,
  type SupplierSummaryDto,
  type SupplierSyncRunDto,
} from "@orinth/types";
import { zValidate } from "../../../lib/validate";
import { requireRoles, type AuthEnv, type SessionResolver } from "../../../middleware/auth";

export interface AdminCatalogRouterDeps {
  catalogService: CatalogService;
  catalogSyncService: CatalogSyncService;
  sessionResolver: SessionResolver;
}

const checkHealthQuerySchema = z.object({
  checkHealth: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

const supplierCodeParamSchema = z.object({
  code: z.string().trim().min(1),
});

const syncRunsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idParamSchema = z.object({
  id: z.string().trim().min(1),
});

export function createAdminCatalogRouter(deps: AdminCatalogRouterDeps) {
  const router = new Hono<AuthEnv>();

  router.use("*", requireRoles(deps.sessionResolver, ["ADMIN", "STAFF"]));

  router.get("/suppliers", zValidate("query", checkHealthQuerySchema), async (c) => {
    const { checkHealth } = c.req.valid("query");
    const data = await deps.catalogService.listSuppliers(checkHealth ?? false);
    const body: ApiSuccessResponse<SupplierSummaryDto[]> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.post(
    "/suppliers/:code/sync",
    zValidate("param", supplierCodeParamSchema),
    zValidate("json", TriggerSupplierSyncBodySchema),
    async (c) => {
      const { code } = c.req.valid("param");
      const payload = c.req.valid("json");
      const data = await deps.catalogSyncService.syncCatalog({
        supplierCode: code,
        scope: payload.scope,
        externalCategoryId: payload.externalCategoryId,
        triggeredBy: "ADMIN",
        autoPublishNew: payload.autoPublishNew,
      });
      const body: ApiSuccessResponse<SupplierSyncRunDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  router.get(
    "/suppliers/:code/sync-runs",
    zValidate("param", supplierCodeParamSchema),
    zValidate("query", syncRunsQuerySchema),
    async (c) => {
      const { code } = c.req.valid("param");
      const { limit } = c.req.valid("query");
      const data = await deps.catalogService.listSyncRuns(code, limit);
      const body: ApiSuccessResponse<SupplierSyncRunDto[]> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  router.get("/catalog/products", zValidate("query", ListAdminProductsQuerySchema), async (c) => {
    const query = c.req.valid("query");
    const data = await deps.catalogService.listAdminProducts(query);
    const body: ApiSuccessResponse<PaginatedResponse<AdminProductDto>> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.patch(
    "/catalog/products/:id",
    zValidate("param", idParamSchema),
    zValidate("json", UpdateAdminProductBodySchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const patch = c.req.valid("json");
      const data = await deps.catalogService.updateAdminProduct(id, patch);
      const body: ApiSuccessResponse<AdminProductDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  router.patch(
    "/catalog/products/:id/offers/bulk-visibility",
    zValidate("param", idParamSchema),
    zValidate("json", BulkUpdateOfferVisibilityBodySchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const payload = c.req.valid("json");
      const data = await deps.catalogService.bulkUpdateProductOfferVisibility(id, payload);
      const body: ApiSuccessResponse<AdminProductDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  router.patch(
    "/catalog/offers/:id",
    zValidate("param", idParamSchema),
    zValidate("json", UpdateAdminOfferBodySchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const patch = c.req.valid("json");
      const data = await deps.catalogService.updateAdminOffer(id, patch);
      const body: ApiSuccessResponse<AdminOfferDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  router.get("/exchange-rates", async (c) => {
    const data = await deps.catalogService.listExchangeRates();
    const body: ApiSuccessResponse<ExchangeRateDto[]> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.put("/exchange-rates", zValidate("json", UpsertExchangeRateBodySchema), async (c) => {
    const payload = c.req.valid("json");
    const authUser = c.get("authUser");
    const data = await deps.catalogService.upsertExchangeRate(payload, authUser.id);
    const body: ApiSuccessResponse<ExchangeRateDto> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  return router;
}
