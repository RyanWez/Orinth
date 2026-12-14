import { z } from "zod";

export const resellCodesAccountSchema = z.object({
  object: z.literal("account").optional(),
  nickname: z.string(),
  email: z.string(),
  status: z.enum(["ACTIVE", "BLOCKED"]),
  balance_usd: z.string(),
  total_orders: z.number().int(),
  total_spent_usd: z.string(),
  created_at: z.string(),
});
export type ResellCodesAccount = z.infer<typeof resellCodesAccountSchema>;

export const resellCodesBrandSubcategorySchema = z.object({
  category_id: z.string().min(1),
  name: z.string(),
  region: z.string().default("GLOBAL"),
  variant: z.string().nullable().optional().default(null),
  image: z.string().nullable().optional().default(null),
});

export const resellCodesBrandSchema = z.object({
  brand: z.string(),
  subcategories: z.array(resellCodesBrandSubcategorySchema),
});

export const resellCodesTopupBrandsResponseSchema = z.object({
  object: z.string().optional(),
  total: z.number().int().optional(),
  data: z.array(resellCodesBrandSchema),
});
export type ResellCodesTopupBrandsResponse = z.infer<typeof resellCodesTopupBrandsResponseSchema>;

export const resellCodesInputFieldSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.string().default("text"),
});

export const resellCodesTopupOfferItemSchema = z.object({
  offer_id: z.string().min(1),
  name: z.string(),
  price_usd: z.string(),
});

export const resellCodesTopupOffersResponseSchema = z.object({
  object: z.string().optional(),
  category_id: z.string().min(1),
  name: z.string(),
  note: z.string().nullable().optional().default(null),
  image: z.string().nullable().optional().default(null),
  fields: z.array(resellCodesInputFieldSchema).default([]),
  offers: z.array(resellCodesTopupOfferItemSchema),
});
export type ResellCodesTopupOffersResponse = z.infer<typeof resellCodesTopupOffersResponseSchema>;

export const resellCodesOrderStatusSchema = z.enum([
  "created",
  "processing",
  "completed",
  "failed",
  "refund",
]);
export type ResellCodesOrderStatus = z.infer<typeof resellCodesOrderStatusSchema>;

export const resellCodesOrderSchema = z.object({
  object: z.string().optional(),
  number: z.number().int(),
  type: z.string(),
  status: resellCodesOrderStatusSchema,
  charged_usd: z.string(),
  status_reason: z.string().nullable().optional().default(null),
  fail_code: z.string().nullable().optional().default(null),
  category_id: z.string().nullable().optional(),
  category_name: z.string().nullable().optional(),
  offer_id: z.string().nullable().optional(),
  offer_name: z.string().nullable().optional(),
  codes: z.array(z.string()).optional(),
  keys: z.array(z.string()).optional(),
  created_at: z.string(),
  status_history: z
    .array(
      z.object({
        status: resellCodesOrderStatusSchema,
        reason: z.string().nullable().optional().default(null),
        at: z.string(),
      }),
    )
    .optional(),
});
export type ResellCodesOrder = z.infer<typeof resellCodesOrderSchema>;

export const resellCodesErrorSchema = z.object({
  error: z.object({
    type: z.string(),
    message: z.string(),
  }),
});
export type ResellCodesErrorPayload = z.infer<typeof resellCodesErrorSchema>;
