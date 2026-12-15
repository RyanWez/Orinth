"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Loader2, Pencil, Search, Star } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
  cn,
} from "@orinth/ui";
import type { AdminProductDto, ProductType } from "@orinth/types";
import { DataTable } from "@/components/data-table";
import { formatMoney, resolveOfferPricePreview } from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";
import { CoverThumb } from "./cover-thumb";
import { ProductEditorDialog } from "./product-editor-dialog";

type PublishFilter = "ALL" | "PUBLISHED" | "DRAFT";

export function CatalogManager() {
  const toast = useToast();
  const { products, suppliers, exchangeRates, updateProduct } = useAdminWorkspace();

  const [searchQuery, setSearchQuery] = useState("");
  const [publishFilter, setPublishFilter] = useState<PublishFilter>("ALL");
  const [supplierFilter, setSupplierFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | ProductType>("ALL");
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredPublishFilter = useDeferredValue(publishFilter);
  const deferredSupplierFilter = useDeferredValue(supplierFilter);
  const deferredTypeFilter = useDeferredValue(typeFilter);

  const isFiltering =
    deferredSearchQuery !== searchQuery ||
    deferredPublishFilter !== publishFilter ||
    deferredSupplierFilter !== supplierFilter ||
    deferredTypeFilter !== typeFilter;

  const mmkRate = exchangeRates.find((r) => r.quoteCurrency === "MMK");
  const mmkRateScaled4 = mmkRate?.rateScaled4 ?? 45_000_000;
  const mmkRoundingStep = mmkRate?.roundingStepMinor ?? 50;

  const supplierMarginMap = useMemo(
    () => new Map(suppliers.map((s) => [s.code, s.defaultMarginBps])),
    [suppliers],
  );

  const countsByStatus = useMemo(() => {
    const published = products.filter((p) => p.isPublished).length;
    return {
      ALL: products.length,
      PUBLISHED: published,
      DRAFT: products.length - published,
    };
  }, [products]);

  const minPriceByProductId = useMemo(() => {
    const priceMap = new Map<string, number | null>();
    for (const item of products) {
      const supplierMargin = supplierMarginMap.get(item.primarySupplierCode) ?? 500;
      let minMinor: number | null = null;

      for (const offer of item.offers ?? []) {
        if (!offer.isPublished || !offer.supplierActive) continue;
        const resolved = resolveOfferPricePreview({
          costUsd4: offer.supplierCostUsd4,
          targetCurrency: "MMK",
          exchangeRateScaled4: mmkRateScaled4,
          roundingStepMinor: mmkRoundingStep,
          fixedSellingPriceMinor: offer.fixedSellingPriceMinor,
          fixedSellingCurrency: offer.fixedSellingCurrency,
          offerMarginBpsOverride: offer.marginBpsOverride,
          productDefaultMarginBps: item.defaultMarginBps,
          supplierDefaultMarginBps: supplierMargin,
        });
        if (minMinor === null || resolved.price.amountMinor < minMinor) {
          minMinor = resolved.price.amountMinor;
        }
      }

      priceMap.set(item.id, minMinor);
    }
    return priceMap;
  }, [mmkRateScaled4, mmkRoundingStep, products, supplierMarginMap]);

  const filteredProducts = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (deferredPublishFilter === "PUBLISHED" && !product.isPublished) return false;
      if (deferredPublishFilter === "DRAFT" && product.isPublished) return false;
      if (
        deferredSupplierFilter !== "ALL" &&
        product.primarySupplierCode !== deferredSupplierFilter
      )
        return false;
      if (deferredTypeFilter !== "ALL" && product.productType !== deferredTypeFilter) return false;
      if (q) {
        const haystack =
          `${product.displayName} ${product.name} ${product.brand} ${product.externalCategoryId} ${product.slug}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    deferredPublishFilter,
    deferredSearchQuery,
    deferredSupplierFilter,
    deferredTypeFilter,
    products,
  ]);

  const editingProduct = useMemo(
    () => products.find((product) => product.id === editingProductId) ?? null,
    [editingProductId, products],
  );

  const handleTogglePublish = useCallback(
    async (product: AdminProductDto) => {
      setTogglingId(product.id);
      const nextPublished = !product.isPublished;
      try {
        await updateProduct(product.id, { isPublished: nextPublished });
        toast.success(
          nextPublished
            ? `${product.displayName} is now published on storefront.`
            : `${product.displayName} moved to Draft.`,
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Failed to update product visibility.",
        );
      } finally {
        setTogglingId(null);
      }
    },
    [toast, updateProduct],
  );

  const getProductRowId = useCallback((row: AdminProductDto) => row.id, []);

  const columns = useMemo<ColumnDef<AdminProductDto>[]>(
    () => [
      {
        accessorKey: "displayName",
        header: "Product",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center gap-3">
              <CoverThumb
                imageUrl={item.resolvedImageUrl}
                brand={item.brand}
                name={item.displayName}
                slug={item.slug}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-foreground truncate text-sm font-bold">{item.displayName}</p>
                  {item.isFeatured && (
                    <Star
                      className="text-coral size-3.5 shrink-0 fill-current"
                      aria-label="Featured"
                    />
                  )}
                </div>
                <p className="text-muted-foreground truncate text-xs">
                  {item.brand} · {item.region}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "primarySupplierCode",
        header: "Supplier",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <Badge variant="outline" className="font-mono text-[10px] uppercase">
              {row.original.primarySupplierCode}
            </Badge>
            <p className="text-muted-foreground font-mono text-[11px]">
              {row.original.externalCategoryId}
            </p>
          </div>
        ),
      },
      {
        id: "pricing",
        header: "Offers & Starting Price",
        cell: ({ row }) => {
          const item = row.original;
          const minMinor = minPriceByProductId.get(item.id) ?? null;

          return (
            <div className="space-y-0.5">
              <span className="text-foreground block font-mono text-xs font-bold tabular-nums">
                {minMinor !== null ? formatMoney({ amountMinor: minMinor, currency: "MMK" }) : "—"}
              </span>
              <span className="text-muted-foreground block text-[11px]">
                {item.offers?.length ?? 0} total offers
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "isPublished",
        header: "Visibility",
        cell: ({ row }) => {
          const item = row.original;
          const busy = togglingId === item.id;
          return (
            <button
              id={`toggle-publish-${item.slug}`}
              type="button"
              disabled={busy}
              onClick={() => void handleTogglePublish(item)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-[transform,color,background-color] duration-150 disabled:opacity-50 motion-safe:active:scale-[0.96]",
                item.isPublished
                  ? "bg-instant-soft text-instant-foreground hover:brightness-95"
                  : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              {busy && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
              {item.isPublished ? "Published" : "Draft"}
            </button>
          );
        },
      },
      {
        id: "actions",
        header: "Manage",
        cell: ({ row }) => (
          <Button
            id={`edit-product-${row.original.slug}`}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditingProductId(row.original.id)}
          >
            <Pencil className="size-3.5" />
            Edit & Pricing
          </Button>
        ),
      },
    ],
    [handleTogglePublish, minPriceByProductId, togglingId],
  );

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            id="catalog-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search games, brands, or category IDs..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LayoutGroup id="catalog-visibility-filter">
            <div
              role="group"
              aria-label="Filter by visibility"
              className="border-border bg-secondary inline-flex rounded-full border p-0.5"
            >
              {(["ALL", "PUBLISHED", "DRAFT"] as const).map((status) => {
                const active = publishFilter === status;
                return (
                  <button
                    key={status}
                    id={`filter-visibility-${status.toLowerCase()}`}
                    type="button"
                    onClick={() => setPublishFilter(status)}
                    className={cn(
                      "relative cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                      active
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="catalog-visibility-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 32, mass: 0.8 }}
                        className="bg-primary absolute inset-0 rounded-full shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <span>
                        {status === "ALL" ? "All" : status === "PUBLISHED" ? "Published" : "Draft"}
                      </span>
                      <span className="font-mono text-[10px] opacity-80">
                        {countsByStatus[status]}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          <Select value={supplierFilter} onValueChange={setSupplierFilter}>
            <SelectTrigger
              id="filter-supplier-select"
              aria-label="Filter by supplier"
              className="w-44"
            >
              <SelectValue placeholder="All Suppliers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Suppliers</SelectItem>
              {suppliers.map((sup) => (
                <SelectItem key={sup.code} value={sup.code}>
                  {sup.name} ({sup.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={typeFilter}
            onValueChange={(value) => setTypeFilter(value as "ALL" | ProductType)}
          >
            <SelectTrigger
              id="filter-type-select"
              aria-label="Filter by product type"
              className="w-36"
            >
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Types</SelectItem>
              <SelectItem value="GAME_TOPUP">Game Top-Ups</SelectItem>
              <SelectItem value="SUBSCRIPTION">Subscriptions</SelectItem>
              <SelectItem value="DIGITAL_CODE">Digital Codes</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className={cn("transition-opacity duration-150", isFiltering && "opacity-80")}>
        <DataTable
          columns={columns}
          data={filteredProducts}
          pageSize={25}
          getRowId={getProductRowId}
          emptyMessage="No catalog products match your current filters."
        />
      </div>

      <ProductEditorDialog product={editingProduct} onClose={() => setEditingProductId(null)} />
    </div>
  );
}
