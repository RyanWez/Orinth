"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Search, Star } from "lucide-react";
import { Badge, Button, Input, cn } from "@orinth/ui";
import type { AdminProductDto, ProductType } from "@orinth/types";
import { DataTable } from "@/components/data-table";
import { formatMoney, resolveOfferPricePreview } from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";
import { CoverThumb } from "./cover-thumb";
import { ProductEditorDialog } from "./product-editor-dialog";

type PublishFilter = "ALL" | "PUBLISHED" | "DRAFT";

export function CatalogManager() {
  const { products, suppliers, exchangeRates, updateProduct } = useAdminWorkspace();

  const [searchQuery, setSearchQuery] = useState("");
  const [publishFilter, setPublishFilter] = useState<PublishFilter>("ALL");
  const [supplierFilter, setSupplierFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | ProductType>("ALL");
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const mmkRate = exchangeRates.find((r) => r.quoteCurrency === "MMK");
  const mmkRateScaled4 = mmkRate?.rateScaled4 ?? 45_000_000;
  const mmkRoundingStep = mmkRate?.roundingStepMinor ?? 50;

  const supplierMarginMap = useMemo(
    () => new Map(suppliers.map((s) => [s.code, s.defaultMarginBps])),
    [suppliers],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (publishFilter === "PUBLISHED" && !product.isPublished) return false;
      if (publishFilter === "DRAFT" && product.isPublished) return false;
      if (supplierFilter !== "ALL" && product.primarySupplierCode !== supplierFilter) return false;
      if (typeFilter !== "ALL" && product.productType !== typeFilter) return false;
      if (q) {
        const haystack =
          `${product.displayName} ${product.name} ${product.brand} ${product.externalCategoryId} ${product.slug}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [products, publishFilter, searchQuery, supplierFilter, typeFilter]);

  const editingProduct = useMemo(
    () => products.find((product) => product.id === editingProductId) ?? null,
    [editingProductId, products],
  );

  const handleTogglePublish = async (product: AdminProductDto) => {
    setTogglingId(product.id);
    try {
      await updateProduct(product.id, { isPublished: !product.isPublished });
    } finally {
      setTogglingId(null);
    }
  };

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
          const activeOffers = (item.offers ?? []).filter((o) => o.isPublished && o.supplierActive);
          const supplierMargin = supplierMarginMap.get(item.primarySupplierCode) ?? 500;
          let minMinor: number | null = null;

          for (const offer of activeOffers) {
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
                "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
                item.isPublished
                  ? "bg-instant-soft text-instant-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mmkRateScaled4, mmkRoundingStep, supplierMarginMap, togglingId],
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
          <div
            role="group"
            aria-label="Filter by visibility"
            className="border-border bg-secondary inline-flex rounded-full border p-0.5"
          >
            {(["ALL", "PUBLISHED", "DRAFT"] as const).map((status) => (
              <button
                key={status}
                id={`filter-visibility-${status.toLowerCase()}`}
                type="button"
                onClick={() => setPublishFilter(status)}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  publishFilter === status
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {status === "ALL" ? "All" : status === "PUBLISHED" ? "Published" : "Draft"}
              </button>
            ))}
          </div>

          <select
            id="filter-supplier-select"
            aria-label="Filter by supplier"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="border-input bg-background text-foreground h-9 rounded-md border px-2.5 text-xs font-medium"
          >
            <option value="ALL">All Suppliers</option>
            {suppliers.map((sup) => (
              <option key={sup.code} value={sup.code}>
                {sup.name} ({sup.code})
              </option>
            ))}
          </select>

          <select
            id="filter-type-select"
            aria-label="Filter by product type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "ALL" | ProductType)}
            className="border-input bg-background text-foreground h-9 rounded-md border px-2.5 text-xs font-medium"
          >
            <option value="ALL">All Types</option>
            <option value="GAME_TOPUP">Game Top-Ups</option>
            <option value="SUBSCRIPTION">Subscriptions</option>
            <option value="DIGITAL_CODE">Digital Codes</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredProducts}
        emptyMessage="No catalog products match your current filters."
      />

      <ProductEditorDialog product={editingProduct} onClose={() => setEditingProductId(null)} />
    </div>
  );
}
