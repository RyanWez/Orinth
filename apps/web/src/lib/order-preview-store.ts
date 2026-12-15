import type {
  CreateOrderBody,
  MediaUploadResponseDto,
  PaymentAccountInfo,
  ProductType,
  PublicOfferDto,
  PublicOrderDto,
  SubmitPaymentSlipBody,
} from "@orinth/types";

const STORAGE_KEY = "orinth-preview-orders-v1";

export const PREVIEW_PAYMENT_ACCOUNTS: PaymentAccountInfo[] = [
  {
    method: "KPAY",
    accountName: "Orinth Digital Services",
    accountNumber: "09-790-000-111",
    note: "Transfer exact MMK total via KBZPay and upload your transfer slip.",
  },
  {
    method: "WAVEPAY",
    accountName: "Orinth Digital Services",
    accountNumber: "09-790-000-222",
    note: "Transfer exact MMK total via WavePay and upload your transfer slip.",
  },
];

export interface PreviewOrderProductContext {
  productName: string;
  productSlug: string;
  productType: ProductType;
  offer: PublicOfferDto;
}

function readOrdersMap(): Record<string, PublicOrderDto> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, PublicOrderDto>;
  } catch {
    return {};
  }
}

function writeOrdersMap(map: Record<string, PublicOrderDto>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in preview mode
  }
}

function makePreviewId(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 10).toUpperCase();
  return `${prefix}_${Date.now()}_${rand}`;
}

export function createPreviewOrder(
  body: CreateOrderBody,
  context: PreviewOrderProductContext,
): PublicOrderDto {
  const map = readOrdersMap();
  const existing = Object.values(map).find(
    (entry) => entry.customerNote === `idem:${body.idempotencyKey}`,
  );
  if (existing) {
    return existing;
  }

  const nowIso = new Date().toISOString();
  const orderId = makePreviewId("ord_prev");
  const suffix = Math.random().toString(16).slice(2, 8).toUpperCase();
  const orderNumber = `ORN-${nowIso.slice(0, 10).replace(/-/g, "")}-${suffix}`;
  const trackingToken = makePreviewId("tok");
  const isWallet = body.paymentMethod === "WALLET";

  const created: PublicOrderDto = {
    id: orderId,
    orderNumber,
    trackingToken,
    status: isWallet ? "COMPLETED" : "PENDING_PAYMENT",
    paymentMethod: body.paymentMethod,
    channel: body.channel,
    productName: context.productName,
    productSlug: context.productSlug,
    productType: context.productType,
    offerName: context.offer.name,
    quantity: body.quantity,
    unitPrice: context.offer.price,
    totalPrice: {
      amountMinor: context.offer.price.amountMinor * body.quantity,
      currency: context.offer.price.currency,
    },
    targetAccount: body.targetAccount,
    customerNote: body.customerNote ?? null,
    contactPhone: body.contactPhone ?? null,
    paymentSubmission: null,
    fulfillment: isWallet
      ? {
          id: makePreviewId("ful_prev"),
          status: "DELIVERED",
          failureReason: null,
          deliveredPayload: {
            message: "Instant preview top-up delivered to target account.",
          },
          submittedAt: nowIso,
          completedAt: nowIso,
          updatedAt: nowIso,
        }
      : null,
    paidAt: isWallet ? nowIso : null,
    completedAt: isWallet ? nowIso : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  map[orderId] = created;
  map[orderNumber] = created;
  writeOrdersMap(map);
  return created;
}

export function getPreviewOrder(idOrNumber: string): PublicOrderDto | null {
  const map = readOrdersMap();
  return map[idOrNumber] ?? null;
}

export async function uploadPreviewSlipFile(file: File): Promise<MediaUploadResponseDto> {
  const allowed = new Set(["image/png", "image/jpeg", "image/webp", "image/avif"]);
  if (!allowed.has(file.type)) {
    throw new Error("Please select a PNG, JPEG, WebP, or AVIF image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Payment slip screenshot must be 5 MB or smaller.");
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read payment slip file"));
    reader.readAsDataURL(file);
  });

  return {
    key: `slips/preview-${Date.now()}.png`,
    url: dataUrl,
    contentType: file.type,
    size: file.size,
  };
}

export function submitPreviewOrderSlip(
  idOrNumber: string,
  body: SubmitPaymentSlipBody,
): PublicOrderDto {
  const map = readOrdersMap();
  const existing = map[idOrNumber];
  if (!existing) {
    throw new Error("Preview order was not found.");
  }

  const nowIso = new Date().toISOString();
  const updated: PublicOrderDto = {
    ...existing,
    paymentSubmission: {
      id: makePreviewId("sub_prev"),
      orderId: existing.id,
      paymentMethod: body.paymentMethod,
      status: "PENDING_REVIEW",
      amount: {
        amountMinor: body.amountMinor,
        currency: existing.totalPrice.currency,
      },
      transactionRef: body.transactionRef,
      senderName: body.senderName,
      senderPhone: body.senderPhone ?? null,
      slipImageUrl: body.slipImageUrl,
      note: body.note ?? null,
      reviewedBy: null,
      reviewNote: null,
      reviewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    updatedAt: nowIso,
  };

  map[updated.id] = updated;
  map[updated.orderNumber] = updated;
  writeOrdersMap(map);
  return updated;
}
