import path from "node:path";
import { Hono } from "hono";
import { z } from "zod";
import {
  MAX_MEDIA_IMAGE_BYTES,
  UnauthorizedError,
  ValidationError,
  type MediaService,
  type OrderAccessContext,
  type OrderService,
} from "@orinth/core";
import {
  CreateOrderBodySchema,
  SubmitPaymentSlipBodySchema,
  type ApiSuccessResponse,
  type MediaUploadResponseDto,
  type PaymentAccountInfo,
  type PublicOrderDto,
} from "@orinth/types";
import { zValidate } from "../../lib/validate";
import type { SessionResolver } from "../../middleware/auth";

export interface OrdersRouterDeps {
  orderService: OrderService;
  mediaService?: MediaService;
  sessionResolver: SessionResolver;
}

const orderIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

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

export function createOrdersRouter(deps: OrdersRouterDeps) {
  const router = new Hono();

  const resolveAccess = async (
    headers: Headers,
    tokenQuery?: string,
  ): Promise<OrderAccessContext> => {
    const user = await deps.sessionResolver(headers);
    const headerToken = headers.get("x-order-token")?.trim();
    const trackingToken = tokenQuery?.trim() || headerToken || undefined;
    return {
      userId: user?.id,
      isAdmin: user?.role === "ADMIN" || user?.role === "STAFF",
      trackingToken,
    };
  };

  router.get("/payment-methods", async (c) => {
    const data = await deps.orderService.getPaymentMethods();
    const body: ApiSuccessResponse<PaymentAccountInfo[]> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.post("/", zValidate("json", CreateOrderBodySchema), async (c) => {
    const payload = c.req.valid("json");
    const user = await deps.sessionResolver(c.req.raw.headers);
    const data = await deps.orderService.createOrder(
      payload,
      user
        ? {
            userId: user.id,
            isAdmin: user.role === "ADMIN" || user.role === "STAFF",
          }
        : undefined,
    );
    const body: ApiSuccessResponse<PublicOrderDto> = {
      ok: true,
      data,
    };
    return c.json(body, 201);
  });

  router.get("/me", async (c) => {
    const user = await deps.sessionResolver(c.req.raw.headers);
    if (!user) {
      throw new UnauthorizedError("Authentication required");
    }
    const data = await deps.orderService.listUserOrders(user.id);
    const body: ApiSuccessResponse<PublicOrderDto[]> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.get("/:id", zValidate("param", orderIdParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const access = await resolveAccess(c.req.raw.headers, c.req.query("token"));
    const data = await deps.orderService.getPublicOrder(id, access);
    const body: ApiSuccessResponse<PublicOrderDto> = {
      ok: true,
      data,
    };
    return c.json(body, 200);
  });

  router.post("/:id/payment-slip/upload", zValidate("param", orderIdParamSchema), async (c) => {
    if (!deps.mediaService) {
      throw new ValidationError("Media upload service is not configured");
    }

    const { id } = c.req.valid("param");
    const access = await resolveAccess(c.req.raw.headers, c.req.query("token"));
    const order = await deps.orderService.assertOrderAccessForSlipUpload(id, access);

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

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const hint = extractFilenameHint(fileEntry.name) ?? `slip-${order.orderNumber}`;

    const uploaded = await deps.mediaService.uploadImage({
      bytes,
      folder: "slips",
      filenameHint: hint,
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

  router.post(
    "/:id/payment-slip",
    zValidate("param", orderIdParamSchema),
    zValidate("json", SubmitPaymentSlipBodySchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const payload = c.req.valid("json");
      const access = await resolveAccess(c.req.raw.headers, c.req.query("token"));
      const data = await deps.orderService.submitPaymentSlip(id, payload, access);
      const body: ApiSuccessResponse<PublicOrderDto> = {
        ok: true,
        data,
      };
      return c.json(body, 200);
    },
  );

  return router;
}
