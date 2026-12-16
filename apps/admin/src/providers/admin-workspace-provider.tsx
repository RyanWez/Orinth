"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdjustWalletBody,
  AdminOfferDto,
  AdminOrderDto,
  AdminProductDto,
  BulkUpdateOfferVisibilityBody,
  ExchangeRateDto,
  MediaUploadResponseDto,
  PaymentAccountInfo,
  ReviewPaymentSubmissionBody,
  SupplierSummaryDto,
  SupplierSyncRunDto,
  TriggerSupplierSyncBody,
  UpdateAdminOfferBody,
  UpdateAdminProductBody,
  UpdatePaymentAccountBody,
  UpsertExchangeRateBody,
  WalletSummaryDto,
} from "@orinth/types";
import {
  AdminApiError,
  adjustAdminWallet,
  bulkPatchAdminProductOfferVisibility,
  fetchAdminOrders,
  fetchAdminPaymentAccounts,
  fetchAdminSuppliers,
  fetchAllAdminProducts,
  fetchExchangeRates,
  fetchSupplierSyncRuns,
  importAdminMediaFromUrl,
  isAdminAuthError,
  isAdminNetworkError,
  patchAdminOffer,
  patchAdminProduct,
  retryAdminOrderFulfillment,
  reviewAdminOrderPayment,
  triggerSupplierSync,
  uploadAdminMedia,
  upsertAdminPaymentAccount,
  upsertExchangeRate,
} from "@/lib/admin-api";
import {
  createInitialPreviewExchangeRates,
  createInitialPreviewOrders,
  createInitialPreviewProducts,
  createInitialPreviewSuppliers,
  createInitialPreviewSyncRuns,
} from "@/lib/admin-preview-data";
import { authClient } from "@/lib/auth-client";

export type WorkspaceConnectionMode =
  "loading" | "live" | "preview" | "auth_required" | "forbidden";

export interface SessionSummary {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface AdminWorkspaceContextValue {
  mode: WorkspaceConnectionMode;
  isPreview: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  sessionUser: SessionSummary | null;
  suppliers: SupplierSummaryDto[];
  syncRuns: SupplierSyncRunDto[];
  products: AdminProductDto[];
  exchangeRates: ExchangeRateDto[];
  orders: AdminOrderDto[];
  paymentAccounts: PaymentAccountInfo[];
  pendingSlipCount: number;
  selectedSyncSupplierCode: string;
  setSelectedSyncSupplierCode: (code: string) => void;
  refreshWorkspace: (checkHealth?: boolean) => Promise<void>;
  syncSupplier: (
    supplierCode: string,
    body: TriggerSupplierSyncBody,
  ) => Promise<SupplierSyncRunDto>;
  updateProduct: (id: string, patch: UpdateAdminProductBody) => Promise<AdminProductDto>;
  updateOffer: (id: string, patch: UpdateAdminOfferBody) => Promise<AdminOfferDto>;
  bulkUpdateOffersVisibility: (
    productId: string,
    body: BulkUpdateOfferVisibilityBody,
  ) => Promise<AdminProductDto>;
  saveExchangeRate: (body: UpsertExchangeRateBody) => Promise<ExchangeRateDto>;
  savePaymentAccount: (body: UpdatePaymentAccountBody) => Promise<PaymentAccountInfo>;
  uploadCustomCover: (
    file: File,
    folder?: "games" | "custom" | "slips",
  ) => Promise<MediaUploadResponseDto>;
  importCoverFromUrl: (url: string, filenameHint?: string) => Promise<MediaUploadResponseDto>;
  reviewPayment: (orderId: string, body: ReviewPaymentSubmissionBody) => Promise<AdminOrderDto>;
  retryFulfillment: (orderId: string) => Promise<AdminOrderDto>;
  adjustWallet: (body: AdjustWalletBody) => Promise<WalletSummaryDto>;
  signOut: () => Promise<void>;
}

const AdminWorkspaceContext = createContext<AdminWorkspaceContextValue | null>(null);

interface LiveSnapshot {
  suppliers: SupplierSummaryDto[];
  products: AdminProductDto[];
  exchangeRates: ExchangeRateDto[];
}

const DEFAULT_PREVIEW_PAYMENT_ACCOUNTS: PaymentAccountInfo[] = [
  {
    method: "KPAY",
    accountName: "Orinth Digital Services",
    accountNumber: "09-790-000-111",
    qrImageUrl: null,
    note: "Transfer exact MMK total and upload your KBZPay screenshot.",
    isActive: true,
  },
  {
    method: "WAVEPAY",
    accountName: "Orinth Digital Services",
    accountNumber: "09-790-000-222",
    qrImageUrl: null,
    note: "Transfer exact MMK total and upload your WavePay screenshot.",
    isActive: true,
  },
];

export function AdminWorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const sessionState = authClient.useSession();

  const [selectedSyncSupplierCode, setSelectedSyncSupplierCode] = useState("resellcodes");

  const [previewSuppliers, setPreviewSuppliers] = useState<SupplierSummaryDto[]>(
    createInitialPreviewSuppliers,
  );
  const [previewSyncRuns, setPreviewSyncRuns] = useState<SupplierSyncRunDto[]>(
    createInitialPreviewSyncRuns,
  );
  const [previewProducts, setPreviewProducts] = useState<AdminProductDto[]>(
    createInitialPreviewProducts,
  );
  const [previewRates, setPreviewRates] = useState<ExchangeRateDto[]>(
    createInitialPreviewExchangeRates,
  );
  const [previewOrders, setPreviewOrders] = useState<AdminOrderDto[]>(createInitialPreviewOrders);
  const [previewPaymentAccounts, setPreviewPaymentAccounts] = useState<PaymentAccountInfo[]>(
    DEFAULT_PREVIEW_PAYMENT_ACCOUNTS,
  );

  const liveQuery = useQuery<LiveSnapshot, AdminApiError>({
    queryKey: ["admin", "workspace"],
    queryFn: async () => {
      const [suppliers, products, exchangeRates] = await Promise.all([
        fetchAdminSuppliers(false),
        fetchAllAdminProducts(),
        fetchExchangeRates(),
      ]);
      return {
        suppliers,
        products,
        exchangeRates,
      };
    },
    retry: false,
  });

  const ordersQuery = useQuery<AdminOrderDto[], AdminApiError>({
    queryKey: ["admin", "orders"],
    queryFn: async () => {
      const page = await fetchAdminOrders({ page: 1, pageSize: 100 });
      return page.items;
    },
    enabled: liveQuery.isSuccess,
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      const hasInFlight = list.some(
        (order) =>
          order.paymentSubmission?.status === "PENDING_REVIEW" ||
          order.status === "PAID" ||
          order.status === "PROCESSING",
      );
      return hasInFlight ? 4_000 : 15_000;
    },
    retry: false,
  });

  const paymentAccountsQuery = useQuery<PaymentAccountInfo[], AdminApiError>({
    queryKey: ["admin", "payment-accounts"],
    queryFn: () => fetchAdminPaymentAccounts(),
    enabled: liveQuery.isSuccess,
    retry: false,
  });

  const syncRunsQuery = useQuery<SupplierSyncRunDto[], AdminApiError>({
    queryKey: ["admin", "sync-runs", selectedSyncSupplierCode],
    queryFn: () => fetchSupplierSyncRuns(selectedSyncSupplierCode, 20),
    enabled: liveQuery.isSuccess,
    retry: false,
  });

  const mode: WorkspaceConnectionMode = useMemo(() => {
    if (liveQuery.isPending) {
      return "loading";
    }
    if (liveQuery.isError) {
      if (isAdminAuthError(liveQuery.error)) {
        return liveQuery.error.status === 403 ? "forbidden" : "auth_required";
      }
      if (isAdminNetworkError(liveQuery.error)) {
        return "preview";
      }
      return "preview";
    }
    return "live";
  }, [liveQuery.error, liveQuery.isError, liveQuery.isPending]);

  const isPreview = mode === "preview";

  const sessionUser: SessionSummary | null = useMemo(() => {
    const rawUser = sessionState.data?.user as
      { id?: string; email?: string; name?: string; role?: string } | undefined;
    if (rawUser?.id && rawUser.email) {
      return {
        id: rawUser.id,
        email: rawUser.email,
        name: rawUser.name ?? rawUser.email,
        role: rawUser.role ?? "USER",
      };
    }
    if (isPreview) {
      return {
        id: "admin_preview",
        email: "admin@orinth.local",
        name: "Preview Operator",
        role: "ADMIN",
      };
    }
    return null;
  }, [isPreview, sessionState.data]);

  const suppliers = useMemo(() => {
    if (liveQuery.isSuccess) {
      return liveQuery.data.suppliers;
    }
    return previewSuppliers;
  }, [liveQuery.data, liveQuery.isSuccess, previewSuppliers]);

  const products = useMemo(() => {
    if (liveQuery.isSuccess) {
      return liveQuery.data.products;
    }
    return previewProducts;
  }, [liveQuery.data, liveQuery.isSuccess, previewProducts]);

  const exchangeRates = useMemo(() => {
    if (liveQuery.isSuccess) {
      return liveQuery.data.exchangeRates;
    }
    return previewRates;
  }, [liveQuery.data, liveQuery.isSuccess, previewRates]);

  const orders = useMemo(() => {
    if (liveQuery.isSuccess) {
      return ordersQuery.data ?? [];
    }
    return previewOrders;
  }, [liveQuery.isSuccess, ordersQuery.data, previewOrders]);

  const paymentAccounts = useMemo(() => {
    if (liveQuery.isSuccess) {
      return paymentAccountsQuery.data ?? DEFAULT_PREVIEW_PAYMENT_ACCOUNTS;
    }
    return previewPaymentAccounts;
  }, [liveQuery.isSuccess, paymentAccountsQuery.data, previewPaymentAccounts]);

  const pendingSlipCount = useMemo(
    () => orders.filter((order) => order.paymentSubmission?.status === "PENDING_REVIEW").length,
    [orders],
  );

  const syncRuns = useMemo(() => {
    if (liveQuery.isSuccess && syncRunsQuery.isSuccess) {
      return syncRunsQuery.data;
    }
    return previewSyncRuns.filter((run) => run.supplierCode === selectedSyncSupplierCode);
  }, [
    liveQuery.isSuccess,
    previewSyncRuns,
    selectedSyncSupplierCode,
    syncRunsQuery.data,
    syncRunsQuery.isSuccess,
  ]);

  const refreshWorkspace = useCallback(
    async (checkHealth = false) => {
      if (isPreview) {
        if (checkHealth) {
          const nowIso = new Date().toISOString();
          setPreviewSuppliers((prev) =>
            prev.map((sup) => ({
              ...sup,
              healthStatus: "HEALTHY",
              liveHealth: {
                healthy: true,
                latencyMs: sup.code === "mock" ? 2 : 118,
                message: "Preview health probe succeeded",
              },
              rateLimit: sup.rateLimit ? { ...sup.rateLimit, updatedAt: nowIso } : null,
            })),
          );
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["admin", "workspace"] }),
          queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
          queryClient.invalidateQueries({ queryKey: ["admin", "payment-accounts"] }),
        ]);
        return;
      }

      if (checkHealth && queryClient.getQueryData<LiveSnapshot>(["admin", "workspace"])) {
        const freshSuppliers = await fetchAdminSuppliers(true);
        queryClient.setQueryData<LiveSnapshot>(["admin", "workspace"], (prev) =>
          prev ? { ...prev, suppliers: freshSuppliers } : prev,
        );
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "workspace"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "payment-accounts"] }),
      ]);
    },
    [isPreview, queryClient],
  );

  const syncSupplier = useCallback(
    async (supplierCode: string, body: TriggerSupplierSyncBody): Promise<SupplierSyncRunDto> => {
      if (isPreview) {
        const now = new Date();
        const finished = new Date(now.getTime() + 650);
        const simulatedRun: SupplierSyncRunDto = {
          id: `run_prev_${now.getTime()}`,
          supplierCode,
          scope: body.scope,
          targetCategoryId: body.externalCategoryId ?? null,
          triggeredBy: "ADMIN",
          status: "COMPLETED",
          productsUpserted:
            body.scope === "CATEGORY_OFFERS"
              ? 1
              : previewProducts.filter((p) => p.primarySupplierCode === supplierCode).length,
          offersUpserted: body.scope === "BRANDS" ? 0 : 4,
          offersDeactivated: 0,
          errorMessage: null,
          startedAt: now.toISOString(),
          finishedAt: finished.toISOString(),
        };
        setPreviewSyncRuns((prev) => [simulatedRun, ...prev]);
        setPreviewSuppliers((prev) =>
          prev.map((sup) =>
            sup.code === supplierCode
              ? {
                  ...sup,
                  lastSyncedAt: finished.toISOString(),
                  rateLimit: sup.rateLimit
                    ? {
                        ...sup.rateLimit,
                        remainingMinute: Math.max(0, (sup.rateLimit.remainingMinute ?? 30) - 1),
                        remainingDay: Math.max(0, (sup.rateLimit.remainingDay ?? 5000) - 1),
                        updatedAt: finished.toISOString(),
                      }
                    : null,
                }
              : sup,
          ),
        );
        return simulatedRun;
      }

      const run = await triggerSupplierSync(supplierCode, body);
      const [freshSuppliers, freshProducts, freshSyncRuns] = await Promise.all([
        fetchAdminSuppliers(false),
        fetchAllAdminProducts(),
        fetchSupplierSyncRuns(supplierCode, 20),
      ]);
      queryClient.setQueryData<LiveSnapshot>(["admin", "workspace"], (prev) =>
        prev
          ? {
              ...prev,
              suppliers: freshSuppliers,
              products: freshProducts,
            }
          : prev,
      );
      queryClient.setQueryData<SupplierSyncRunDto[]>(
        ["admin", "sync-runs", supplierCode],
        freshSyncRuns,
      );
      return run;
    },
    [isPreview, previewProducts, queryClient],
  );

  const updateProduct = useCallback(
    async (id: string, patch: UpdateAdminProductBody): Promise<AdminProductDto> => {
      if (isPreview) {
        let updatedRecord: AdminProductDto | null = null;
        setPreviewProducts((prev) =>
          prev.map((product) => {
            if (product.id !== id) return product;
            const customName =
              patch.customName !== undefined ? patch.customName : product.customName;
            const customImageUrl =
              patch.customImageUrl !== undefined ? patch.customImageUrl : product.customImageUrl;
            const next: AdminProductDto = {
              ...product,
              customName,
              displayName: customName ?? product.name,
              customImageUrl,
              resolvedImageUrl: customImageUrl ?? product.imageUrl,
              note: patch.note !== undefined ? patch.note : product.note,
              defaultMarginBps:
                patch.defaultMarginBps !== undefined
                  ? patch.defaultMarginBps
                  : product.defaultMarginBps,
              isFeatured: patch.isFeatured !== undefined ? patch.isFeatured : product.isFeatured,
              isPublished:
                patch.isPublished !== undefined ? patch.isPublished : product.isPublished,
              sortOrder: patch.sortOrder !== undefined ? patch.sortOrder : product.sortOrder,
            };
            updatedRecord = next;
            return next;
          }),
        );
        if (!updatedRecord) {
          throw new Error(`Preview product ${id} not found`);
        }
        return updatedRecord;
      }

      const updated = await patchAdminProduct(id, patch);
      queryClient.setQueryData<LiveSnapshot>(["admin", "workspace"], (prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((product) =>
                product.id === updated.id ? updated : product,
              ),
            }
          : prev,
      );
      return updated;
    },
    [isPreview, queryClient],
  );

  const updateOffer = useCallback(
    async (id: string, patch: UpdateAdminOfferBody): Promise<AdminOfferDto> => {
      if (isPreview) {
        let updatedOffer: AdminOfferDto | null = null;
        setPreviewProducts((prev) =>
          prev.map((product) => ({
            ...product,
            offers: product.offers?.map((offer) => {
              if (offer.id !== id) return offer;
              const customName =
                patch.customName !== undefined ? patch.customName : offer.customName;
              const groupName = patch.groupName !== undefined ? patch.groupName : offer.groupName;
              const next: AdminOfferDto = {
                ...offer,
                customName,
                displayName: customName ?? offer.name,
                groupName,
                resolvedGroup: groupName ?? offer.resolvedGroup,
                marginBpsOverride:
                  patch.marginBpsOverride !== undefined
                    ? patch.marginBpsOverride
                    : offer.marginBpsOverride,
                fixedSellingPriceMinor:
                  patch.fixedSellingPriceMinor !== undefined
                    ? patch.fixedSellingPriceMinor
                    : offer.fixedSellingPriceMinor,
                fixedSellingCurrency:
                  patch.fixedSellingCurrency !== undefined
                    ? patch.fixedSellingCurrency
                    : offer.fixedSellingCurrency,
                isPublished:
                  patch.isPublished !== undefined ? patch.isPublished : offer.isPublished,
                sortOrder: patch.sortOrder !== undefined ? patch.sortOrder : offer.sortOrder,
              };
              updatedOffer = next;
              return next;
            }),
          })),
        );
        if (!updatedOffer) {
          throw new Error(`Preview offer ${id} not found`);
        }
        return updatedOffer;
      }

      const updated = await patchAdminOffer(id, patch);
      queryClient.setQueryData<LiveSnapshot>(["admin", "workspace"], (prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((product) =>
                product.id === updated.productId
                  ? {
                      ...product,
                      offers: product.offers?.map((offer) =>
                        offer.id === updated.id ? updated : offer,
                      ),
                    }
                  : product,
              ),
            }
          : prev,
      );
      return updated;
    },
    [isPreview, queryClient],
  );

  const bulkUpdateOffersVisibility = useCallback(
    async (productId: string, body: BulkUpdateOfferVisibilityBody): Promise<AdminProductDto> => {
      if (isPreview) {
        let updatedProduct: AdminProductDto | null = null;
        const targetIds = body.offerIds ? new Set(body.offerIds) : null;
        setPreviewProducts((prev) =>
          prev.map((product) => {
            if (product.id !== productId) return product;
            const next: AdminProductDto = {
              ...product,
              offers: product.offers?.map((offer) =>
                !targetIds || targetIds.has(offer.id)
                  ? { ...offer, isPublished: body.isPublished }
                  : offer,
              ),
            };
            updatedProduct = next;
            return next;
          }),
        );
        if (!updatedProduct) {
          throw new Error(`Preview product ${productId} not found`);
        }
        return updatedProduct;
      }

      const updated = await bulkPatchAdminProductOfferVisibility(productId, body);
      queryClient.setQueryData<LiveSnapshot>(["admin", "workspace"], (prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((product) =>
                product.id === updated.id ? updated : product,
              ),
            }
          : prev,
      );
      return updated;
    },
    [isPreview, queryClient],
  );

  const saveExchangeRate = useCallback(
    async (body: UpsertExchangeRateBody): Promise<ExchangeRateDto> => {
      if (isPreview) {
        const nowIso = new Date().toISOString();
        let saved: ExchangeRateDto | null = null;
        setPreviewRates((prev) => {
          const existing = prev.find(
            (r) => r.baseCurrency === body.baseCurrency && r.quoteCurrency === body.quoteCurrency,
          );
          if (existing) {
            const updated: ExchangeRateDto = {
              ...existing,
              rateScaled4: body.rateScaled4,
              roundingStepMinor: body.roundingStepMinor ?? existing.roundingStepMinor,
              updatedBy: "admin_preview",
              updatedAt: nowIso,
            };
            saved = updated;
            return prev.map((r) => (r.id === existing.id ? updated : r));
          }
          const created: ExchangeRateDto = {
            id: `rate_prev_${body.quoteCurrency.toLowerCase()}`,
            baseCurrency: body.baseCurrency,
            quoteCurrency: body.quoteCurrency,
            rateScaled4: body.rateScaled4,
            roundingStepMinor: body.roundingStepMinor ?? (body.quoteCurrency === "MMK" ? 50 : 1),
            updatedBy: "admin_preview",
            updatedAt: nowIso,
          };
          saved = created;
          return [...prev, created];
        });
        return saved!;
      }

      const saved = await upsertExchangeRate(body);
      queryClient.setQueryData<LiveSnapshot>(["admin", "workspace"], (prev) => {
        if (!prev) return prev;
        const exists = prev.exchangeRates.some(
          (rate) =>
            rate.id === saved.id ||
            (rate.baseCurrency === saved.baseCurrency &&
              rate.quoteCurrency === saved.quoteCurrency),
        );
        return {
          ...prev,
          exchangeRates: exists
            ? prev.exchangeRates.map((rate) =>
                rate.id === saved.id ||
                (rate.baseCurrency === saved.baseCurrency &&
                  rate.quoteCurrency === saved.quoteCurrency)
                  ? saved
                  : rate,
              )
            : [...prev.exchangeRates, saved],
        };
      });
      return saved;
    },
    [isPreview, queryClient],
  );

  const savePaymentAccount = useCallback(
    async (body: UpdatePaymentAccountBody): Promise<PaymentAccountInfo> => {
      if (isPreview) {
        const nextItem: PaymentAccountInfo = {
          method: body.method,
          accountName: body.accountName,
          accountNumber: body.accountNumber,
          qrImageUrl: body.qrImageUrl ?? null,
          note: body.note ?? undefined,
          isActive: body.isActive,
        };
        setPreviewPaymentAccounts((prev) =>
          prev.some((acc) => acc.method === body.method)
            ? prev.map((acc) => (acc.method === body.method ? nextItem : acc))
            : [...prev, nextItem],
        );
        return nextItem;
      }

      const saved = await upsertAdminPaymentAccount(body);
      queryClient.setQueryData<PaymentAccountInfo[]>(["admin", "payment-accounts"], (prev) => {
        if (!prev) return [saved];
        return prev.some((acc) => acc.method === saved.method)
          ? prev.map((acc) => (acc.method === saved.method ? saved : acc))
          : [...prev, saved];
      });
      return saved;
    },
    [isPreview, queryClient],
  );

  const uploadCustomCover = useCallback(
    async (
      file: File,
      folder: "games" | "custom" | "slips" = "custom",
    ): Promise<MediaUploadResponseDto> => {
      if (isPreview) {
        const allowed = new Set(["image/png", "image/jpeg", "image/webp", "image/avif"]);
        if (!allowed.has(file.type)) {
          throw new Error("Please upload a PNG, JPEG, WebP, or AVIF image.");
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error("Image must be 5 MB or smaller.");
        }
        const previewUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Failed to read selected image file"));
          reader.readAsDataURL(file);
        });
        return {
          key: `${folder}/preview-${file.name.toLowerCase().replace(/[^a-z0-9._-]/g, "-")}`,
          url: previewUrl,
          contentType: file.type,
          size: file.size,
        };
      }

      return uploadAdminMedia(file, folder);
    },
    [isPreview],
  );

  const importCoverFromUrl = useCallback(
    async (url: string, filenameHint?: string): Promise<MediaUploadResponseDto> => {
      const trimmed = url.trim();
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        throw new Error("Please enter a valid HTTP or HTTPS image URL.");
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Cover URL must start with http:// or https://");
      }

      if (isPreview) {
        return {
          key: `custom/${filenameHint ? filenameHint.toLowerCase().replace(/[^a-z0-9._-]/g, "-") : "imported"}-preview.webp`,
          url: parsed.toString(),
          contentType: "image/webp",
          size: 24576,
        };
      }

      return importAdminMediaFromUrl({
        url: parsed.toString(),
        folder: "custom",
        filenameHint,
      });
    },
    [isPreview],
  );

  const reviewPayment = useCallback(
    async (orderId: string, body: ReviewPaymentSubmissionBody): Promise<AdminOrderDto> => {
      if (isPreview) {
        const existing = previewOrders.find((item) => item.id === orderId);
        if (!existing) {
          throw new Error(`Order ${orderId} was not found in preview workspace.`);
        }
        if (!existing.paymentSubmission) {
          throw new Error(`Order ${existing.orderNumber} has no payment slip to review.`);
        }
        const nowIso = new Date().toISOString();
        const reviewerId = sessionUser?.id ?? "admin_preview";
        const approved = body.decision === "APPROVE";

        const updatedOrder: AdminOrderDto = {
          ...existing,
          status: approved ? "COMPLETED" : "CANCELLED",
          paidAt: approved ? (existing.paidAt ?? nowIso) : existing.paidAt,
          completedAt: approved ? nowIso : existing.completedAt,
          updatedAt: nowIso,
          paymentSubmission: {
            ...existing.paymentSubmission,
            status: approved ? "APPROVED" : "REJECTED",
            reviewedBy: reviewerId,
            reviewNote:
              body.reviewNote ?? (approved ? null : "Payment slip rejected in Preview Mode"),
            reviewedAt: nowIso,
            updatedAt: nowIso,
          },
          fulfillment: approved
            ? {
                id: existing.fulfillment?.id ?? `ful_preview_${orderId}`,
                status: "DELIVERED",
                supplierCode: existing.supplierCode,
                idempotencyKey: existing.fulfillment?.idempotencyKey ?? `fulfill_${orderId}_1`,
                supplierOrderId:
                  existing.fulfillment?.supplierOrderId ??
                  `mock-${existing.orderNumber.toLowerCase()}`,
                attemptCount: (existing.fulfillment?.attemptCount ?? 0) + 1,
                failCode: null,
                failureReason: null,
                deliveredPayload: existing.fulfillment?.deliveredPayload ?? {
                  status: "DELIVERED",
                  note: "Approved and delivered in Preview Mode",
                },
                rawPayload: existing.fulfillment?.rawPayload ?? null,
                submittedAt: existing.fulfillment?.submittedAt ?? nowIso,
                lastPolledAt: nowIso,
                completedAt: nowIso,
                updatedAt: nowIso,
              }
            : existing.fulfillment,
        };

        setPreviewOrders((prev) => prev.map((item) => (item.id === orderId ? updatedOrder : item)));
        return updatedOrder;
      }

      const updated = await reviewAdminOrderPayment(orderId, body);
      queryClient.setQueryData<AdminOrderDto[]>(["admin", "orders"], (prev) =>
        prev ? prev.map((order) => (order.id === updated.id ? updated : order)) : [updated],
      );
      return updated;
    },
    [isPreview, previewOrders, queryClient, sessionUser],
  );

  const retryFulfillment = useCallback(
    async (orderId: string): Promise<AdminOrderDto> => {
      if (isPreview) {
        const existing = previewOrders.find((item) => item.id === orderId);
        if (!existing) {
          throw new Error(`Order ${orderId} was not found in preview workspace.`);
        }
        const nowIso = new Date().toISOString();
        const updatedOrder: AdminOrderDto = {
          ...existing,
          status: "COMPLETED",
          paidAt: existing.paidAt ?? nowIso,
          completedAt: nowIso,
          updatedAt: nowIso,
          fulfillment: {
            id: existing.fulfillment?.id ?? `ful_preview_${orderId}`,
            status: "DELIVERED",
            supplierCode: existing.supplierCode,
            idempotencyKey: existing.fulfillment?.idempotencyKey ?? `fulfill_${orderId}_retry`,
            supplierOrderId:
              existing.fulfillment?.supplierOrderId ?? `mock-${existing.orderNumber.toLowerCase()}`,
            attemptCount: (existing.fulfillment?.attemptCount ?? 0) + 1,
            failCode: null,
            failureReason: null,
            deliveredPayload: {
              status: "DELIVERED",
              note: "Retried and delivered in Preview Mode",
            },
            rawPayload: null,
            submittedAt: existing.fulfillment?.submittedAt ?? nowIso,
            lastPolledAt: nowIso,
            completedAt: nowIso,
            updatedAt: nowIso,
          },
        };

        setPreviewOrders((prev) => prev.map((item) => (item.id === orderId ? updatedOrder : item)));
        return updatedOrder;
      }

      const updated = await retryAdminOrderFulfillment(orderId);
      queryClient.setQueryData<AdminOrderDto[]>(["admin", "orders"], (prev) =>
        prev ? prev.map((order) => (order.id === updated.id ? updated : order)) : [updated],
      );
      return updated;
    },
    [isPreview, previewOrders, queryClient],
  );

  const adjustWallet = useCallback(
    async (body: AdjustWalletBody): Promise<WalletSummaryDto> => {
      if (isPreview) {
        const nowIso = new Date().toISOString();
        const nextBalance = Math.max(0, body.amountMinor);
        const walletId = `wal_preview_${body.userId}`;
        return {
          account: {
            id: walletId,
            userId: body.userId,
            currency: body.currency,
            balanceMinor: nextBalance,
            updatedAt: nowIso,
          },
          entries: [
            {
              id: `wled_preview_${Date.now()}`,
              walletAccountId: walletId,
              orderId: null,
              type: body.type,
              amountMinor: body.amountMinor,
              balanceAfterMinor: nextBalance,
              currency: body.currency,
              referenceId: `admin:${body.referenceId}`,
              note: body.note ?? null,
              createdBy: sessionUser?.id ?? "admin_preview",
              createdAt: nowIso,
            },
          ],
        };
      }

      const summary = await adjustAdminWallet(body);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "workspace"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "payment-accounts"] }),
      ]);
      return summary;
    },
    [isPreview, queryClient, sessionUser],
  );

  const signOut = useCallback(async () => {
    if (!isPreview) {
      await authClient.signOut();
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    }
  }, [isPreview, queryClient]);

  const isFetchingWorkspace =
    (liveQuery.isFetching && !liveQuery.isPending) ||
    (ordersQuery.isFetching && !ordersQuery.isPending);

  const value = useMemo<AdminWorkspaceContextValue>(
    () => ({
      mode,
      isPreview,
      isLoading: liveQuery.isPending,
      isRefreshing: isFetchingWorkspace,
      sessionUser,
      suppliers,
      syncRuns,
      products,
      exchangeRates,
      orders,
      paymentAccounts,
      pendingSlipCount,
      selectedSyncSupplierCode,
      setSelectedSyncSupplierCode,
      refreshWorkspace,
      syncSupplier,
      updateProduct,
      updateOffer,
      bulkUpdateOffersVisibility,
      saveExchangeRate,
      savePaymentAccount,
      uploadCustomCover,
      importCoverFromUrl,
      reviewPayment,
      retryFulfillment,
      adjustWallet,
      signOut,
    }),
    [
      adjustWallet,
      bulkUpdateOffersVisibility,
      exchangeRates,
      importCoverFromUrl,
      isFetchingWorkspace,
      isPreview,
      liveQuery.isPending,
      mode,
      orders,
      paymentAccounts,
      pendingSlipCount,
      products,
      refreshWorkspace,
      retryFulfillment,
      reviewPayment,
      saveExchangeRate,
      savePaymentAccount,
      selectedSyncSupplierCode,
      sessionUser,
      signOut,
      suppliers,
      syncRuns,
      syncSupplier,
      updateOffer,
      updateProduct,
      uploadCustomCover,
    ],
  );

  return <AdminWorkspaceContext.Provider value={value}>{children}</AdminWorkspaceContext.Provider>;
}

export function useAdminWorkspace(): AdminWorkspaceContextValue {
  const ctx = useContext(AdminWorkspaceContext);
  if (!ctx) {
    throw new Error("useAdminWorkspace must be used inside AdminWorkspaceProvider");
  }
  return ctx;
}
