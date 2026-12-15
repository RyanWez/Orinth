import { Hono } from "hono";
import { z } from "zod";
import { UnauthorizedError, type WalletService } from "@orinth/core";
import { CurrencyCodeSchema, type ApiSuccessResponse, type WalletSummaryDto } from "@orinth/types";
import { zValidate } from "../../lib/validate";
import type { SessionResolver } from "../../middleware/auth";

export interface WalletRouterDeps {
  walletService: WalletService;
  sessionResolver: SessionResolver;
}

const walletQuerySchema = z.object({
  currency: CurrencyCodeSchema.default("MMK"),
});

export function createWalletRouter(deps: WalletRouterDeps) {
  const router = new Hono();

  router.get("/", zValidate("query", walletQuerySchema), async (c) => {
    const user = await deps.sessionResolver(c.req.raw.headers);
    if (!user) {
      throw new UnauthorizedError("Authentication required");
    }
    const { currency } = c.req.valid("query");
    const data = await deps.walletService.getWalletSummary(user.id, currency);
    const body: ApiSuccessResponse<WalletSummaryDto> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  return router;
}
