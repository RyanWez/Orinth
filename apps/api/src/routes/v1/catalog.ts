import { Hono } from "hono";
import { z } from "zod";
import type { CatalogService } from "@orinth/core";
import {
  CurrencyCodeSchema,
  ListPublicProductsQuerySchema,
  type ApiSuccessResponse,
  type PaginatedResponse,
  type PublicProductDetailDto,
  type PublicProductSummaryDto,
} from "@orinth/types";
import { zValidate } from "../../lib/validate";

const productSlugParamSchema = z.object({
  slug: z.string().trim().min(1),
});

const productDetailQuerySchema = z.object({
  currency: CurrencyCodeSchema.optional(),
});

export function createPublicCatalogRouter(catalogService: CatalogService) {
  const router = new Hono();

  router.get("/products", zValidate("query", ListPublicProductsQuerySchema), async (c) => {
    const query = c.req.valid("query");
    const data = await catalogService.listPublicProducts(query);
    const body: ApiSuccessResponse<PaginatedResponse<PublicProductSummaryDto>> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.get(
    "/products/:slug",
    zValidate("param", productSlugParamSchema),
    zValidate("query", productDetailQuerySchema),
    async (c) => {
      const { slug } = c.req.valid("param");
      const { currency } = c.req.valid("query");
      const data = await catalogService.getPublicProductBySlug(slug, currency);
      const body: ApiSuccessResponse<PublicProductDetailDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  return router;
}
