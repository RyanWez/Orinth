import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { UnauthorizedError } from "@orinth/core";
import type { ApiSuccessResponse } from "@orinth/types";

export interface WebhooksRouterOptions {
  telegramWebhookSecret?: string;
}

const supplierParamsSchema = z.object({
  supplierCode: z.string().min(1),
});

export function createWebhooksRouter(options: WebhooksRouterOptions = {}) {
  const router = new Hono();

  router.post("/suppliers/:supplierCode", zValidator("param", supplierParamsSchema), (c) => {
    const { supplierCode } = c.req.valid("param");
    const body: ApiSuccessResponse<{ accepted: boolean; supplierCode: string; status: string }> = {
      ok: true,
      data: {
        accepted: true,
        supplierCode,
        status: "stub",
      },
    };
    return c.json(body, 202);
  });

  router.post("/telegram", (c) => {
    if (options.telegramWebhookSecret) {
      const providedSecret = c.req.header("x-telegram-bot-api-secret-token");
      if (providedSecret !== options.telegramWebhookSecret) {
        throw new UnauthorizedError("Invalid Telegram webhook secret");
      }
    }

    const body: ApiSuccessResponse<{ received: boolean }> = {
      ok: true,
      data: { received: true },
    };
    return c.json(body, 200);
  });

  return router;
}
