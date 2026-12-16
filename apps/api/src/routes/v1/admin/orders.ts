import { Hono } from "hono";
import { z } from "zod";
import type { OrderService, WalletService } from "@orinth/core";
import {
  AdjustWalletBodySchema,
  ListAdminOrdersQuerySchema,
  ReviewPaymentSubmissionBodySchema,
  UpdatePaymentAccountBodySchema,
  type AdminOrderDto,
  type ApiSuccessResponse,
  type PaginatedResponse,
  type PaymentAccountInfo,
  type WalletSummaryDto,
} from "@orinth/types";
import { zValidate } from "../../../lib/validate";
import { requireRoles, type AuthEnv, type SessionResolver } from "../../../middleware/auth";

export interface AdminOrdersRouterDeps {
  orderService: OrderService;
  walletService: WalletService;
  sessionResolver: SessionResolver;
}

const idParamSchema = z.object({
  id: z.string().trim().min(1),
});

export function createAdminOrdersRouter(deps: AdminOrdersRouterDeps) {
  const router = new Hono<AuthEnv>();

  const requireAdminStaff = requireRoles(deps.sessionResolver, ["ADMIN", "STAFF"]);
  router.use("/orders", requireAdminStaff);
  router.use("/orders/*", requireAdminStaff);
  router.use("/payment-accounts", requireAdminStaff);
  router.use("/wallet/*", requireAdminStaff);

  router.get("/orders", zValidate("query", ListAdminOrdersQuerySchema), async (c) => {
    const query = c.req.valid("query");
    const data = await deps.orderService.listAdminOrders(query);
    const body: ApiSuccessResponse<PaginatedResponse<AdminOrderDto>> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.get("/orders/:id", zValidate("param", idParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const data = await deps.orderService.getAdminOrder(id);
    const body: ApiSuccessResponse<AdminOrderDto> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.post(
    "/orders/:id/payment-review",
    zValidate("param", idParamSchema),
    zValidate("json", ReviewPaymentSubmissionBodySchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const payload = c.req.valid("json");
      const authUser = c.get("authUser");
      const data = await deps.orderService.reviewPaymentSubmission(id, payload, authUser.id);
      const body: ApiSuccessResponse<AdminOrderDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  router.post("/orders/:id/retry-fulfillment", zValidate("param", idParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const authUser = c.get("authUser");
    const data = await deps.orderService.retryOrderFulfillment(id, authUser.id);
    const body: ApiSuccessResponse<AdminOrderDto> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.post("/wallet/adjust", zValidate("json", AdjustWalletBodySchema), async (c) => {
    const payload = c.req.valid("json");
    const authUser = c.get("authUser");
    const data = await deps.walletService.adminAdjustBalance(payload, authUser.id);
    const body: ApiSuccessResponse<WalletSummaryDto> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.get("/payment-accounts", async (c) => {
    const data = await deps.orderService.listAdminPaymentAccounts();
    const body: ApiSuccessResponse<PaymentAccountInfo[]> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.put("/payment-accounts", zValidate("json", UpdatePaymentAccountBodySchema), async (c) => {
    const payload = c.req.valid("json");
    const authUser = c.get("authUser");
    const data = await deps.orderService.updatePaymentAccount(payload, authUser.id);
    const body: ApiSuccessResponse<PaymentAccountInfo> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  return router;
}
