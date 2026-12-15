"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ImagePlus, RefreshCw, RotateCcw, Save, Star, Upload, X } from "lucide-react";
import { Badge, Button, Input, cn } from "@orinth/ui";
import type { AdminOfferDto, AdminProductDto, CurrencyCode } from "@orinth/types";
import {
  formatBpsToPercent,
  formatMoney,
  formatUsd4,
  parseMarginPercentToBps,
  resolveOfferPricePreview,
} from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";
import { CoverThumb } from "./cover-thumb";

export interface ProductEditorDialogProps {
  product: AdminProductDto | null;
  onClose: () => void;
}

interface OfferDraftRow {
  fixedMmkInput: string;
  marginPercentInput: string;
  isPublished: boolean;
}

function OfferRowEditor({
  offer,
  productDefaultMarginBps,
  supplierDefaultMarginBps,
  mmkRateScaled4,
  mmkRoundingStep,
  onSaveOffer,
}: {
  offer: AdminOfferDto;
  productDefaultMarginBps: number | null;
  supplierDefaultMarginBps: number;
  mmkRateScaled4: number;
  mmkRoundingStep: number;
  onSaveOffer: (
    offerId: string,
    patch: {
      fixedSellingPriceMinor: number | null;
      fixedSellingCurrency: CurrencyCode | null;
      marginBpsOverride: number | null;
      isPublished: boolean;
    },
  ) => Promise<void>;
}) {
  const [draft, setDraft] = useState<OfferDraftRow>(() => ({
    fixedMmkInput:
      offer.fixedSellingPriceMinor !== null && offer.fixedSellingCurrency === "MMK"
        ? String(offer.fixedSellingPriceMinor)
        : "",
    marginPercentInput:
      offer.marginBpsOverride !== null ? formatBpsToPercent(offer.marginBpsOverride) : "",
    isPublished: offer.isPublished,
  }));
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const parsedFixedMmk = (() => {
    const trimmed = draft.fixedMmkInput.trim();
    if (!trimmed) return null;
    if (!/^\d+$/.test(trimmed)) return NaN;
    return Number(trimmed);
  })();

  const parsedMarginBps = (() => {
    const trimmed = draft.marginPercentInput.trim();
    if (!trimmed) return null;
    const bps = parseMarginPercentToBps(trimmed);
    return bps === null ? NaN : bps;
  })();

  const liveResolved = resolveOfferPricePreview({
    costUsd4: offer.supplierCostUsd4,
    targetCurrency: "MMK",
    exchangeRateScaled4: mmkRateScaled4,
    roundingStepMinor: mmkRoundingStep,
    fixedSellingPriceMinor: Number.isNaN(parsedFixedMmk) ? null : parsedFixedMmk,
    fixedSellingCurrency: parsedFixedMmk !== null && !Number.isNaN(parsedFixedMmk) ? "MMK" : null,
    offerMarginBpsOverride: Number.isNaN(parsedMarginBps) ? null : parsedMarginBps,
    productDefaultMarginBps,
    supplierDefaultMarginBps,
  });

  const handleSave = async () => {
    setRowError(null);
    if (Number.isNaN(parsedFixedMmk)) {
      setRowError("Fixed MMK must be a whole non-negative integer.");
      return;
    }
    if (Number.isNaN(parsedMarginBps)) {
      setRowError("Margin % must be between 0 and 500 (up to 2 decimals).");
      return;
    }

    setSaving(true);
    try {
      await onSaveOffer(offer.id, {
        fixedSellingPriceMinor: parsedFixedMmk,
        fixedSellingCurrency: parsedFixedMmk !== null ? "MMK" : null,
        marginBpsOverride: parsedMarginBps,
        isPublished: draft.isPublished,
      });
    } catch (error) {
      setRowError(error instanceof Error ? error.message : "Failed to save offer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr className="border-border/70 border-b align-top last:border-0">
      <td className="px-3 py-3">
        <div className="space-y-0.5">
          <p className="text-foreground text-xs font-semibold">{offer.displayName}</p>
          <p className="text-muted-foreground font-mono text-[11px]">{offer.externalOfferId}</p>
          {rowError && <p className="text-destructive text-[11px]">{rowError}</p>}
        </div>
      </td>
      <td className="px-3 py-3 font-mono text-xs tabular-nums">
        {formatUsd4(offer.supplierCostUsd4)}
      </td>
      <td className="px-3 py-3">
        <div className="space-y-1">
          <span className="text-foreground block font-mono text-xs font-bold tabular-nums">
            {formatMoney(liveResolved.price)}
          </span>
          <Badge variant="outline" className="font-mono text-[10px]">
            {liveResolved.source}
          </Badge>
        </div>
      </td>
      <td className="px-3 py-3">
        <Input
          aria-label={`Fixed MMK price for ${offer.displayName}`}
          placeholder="Auto"
          value={draft.fixedMmkInput}
          onChange={(e) => setDraft((prev) => ({ ...prev, fixedMmkInput: e.target.value }))}
          className="h-8 w-28 font-mono text-xs"
        />
      </td>
      <td className="px-3 py-3">
        <Input
          aria-label={`Margin override percent for ${offer.displayName}`}
          placeholder="Inherit"
          value={draft.marginPercentInput}
          onChange={(e) => setDraft((prev) => ({ ...prev, marginPercentInput: e.target.value }))}
          className="h-8 w-20 font-mono text-xs"
        />
      </td>
      <td className="px-3 py-3">
        <button
          type="button"
          onClick={() => setDraft((prev) => ({ ...prev, isPublished: !prev.isPublished }))}
          className={cn(
            "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
            draft.isPublished
              ? "bg-instant-soft text-instant-foreground"
              : "bg-secondary text-muted-foreground",
          )}
        >
          {draft.isPublished ? "Active" : "Hidden"}
        </button>
      </td>
      <td className="px-3 py-3 text-right">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => void handleSave()}
          className="h-8 px-2.5 text-xs"
        >
          <Save className="size-3" />
          {saving ? "..." : "Save"}
        </Button>
      </td>
    </tr>
  );
}

export function ProductEditorDialog({ product, onClose }: ProductEditorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (product) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [product]);

  return (
    <dialog
      ref={dialogRef}
      id="product-editor-dialog"
      aria-labelledby="product-editor-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
      className="bg-card text-foreground border-border m-auto max-h-[90vh] w-[min(96vw,58rem)] overflow-hidden rounded-2xl border p-0 shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-xs"
    >
      {product && <ProductEditorContent key={product.id} product={product} onClose={onClose} />}
    </dialog>
  );
}

function ProductEditorContent({
  product,
  onClose,
}: {
  product: AdminProductDto;
  onClose: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { suppliers, exchangeRates, updateProduct, updateOffer, syncSupplier, uploadCustomCover } =
    useAdminWorkspace();

  const [customName, setCustomName] = useState(() => product.customName ?? "");
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(() => product.customImageUrl);
  const [note, setNote] = useState(() => product.note ?? "");
  const [marginPercent, setMarginPercent] = useState(() =>
    product.defaultMarginBps !== null ? formatBpsToPercent(product.defaultMarginBps) : "",
  );
  const [sortOrder, setSortOrder] = useState(() => String(product.sortOrder));
  const [isFeatured, setIsFeatured] = useState(() => product.isFeatured);
  const [isPublished, setIsPublished] = useState(() => product.isPublished);

  const [dragOver, setDragOver] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [syncingOffers, setSyncingOffers] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const mmkRate = exchangeRates.find((r) => r.quoteCurrency === "MMK");
  const mmkRateScaled4 = mmkRate?.rateScaled4 ?? 45_000_000;
  const mmkRoundingStep = mmkRate?.roundingStepMinor ?? 50;

  const supplierDefaultMarginBps =
    suppliers.find((s) => s.code === product.primarySupplierCode)?.defaultMarginBps ?? 500;

  const handleFileSelected = async (file: File) => {
    setUploadingCover(true);
    setStatusMessage(null);
    try {
      const uploaded = await uploadCustomCover(file);
      setCustomImageUrl(uploaded.url);
      setStatusMessage({
        kind: "success",
        text: `Uploaded white-label cover (${Math.round(uploaded.size / 1024)} KB). Click Save Product to publish.`,
      });
    } catch (error) {
      setStatusMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "Cover upload failed.",
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  const handleSaveProduct = async () => {
    setStatusMessage(null);

    const parsedMargin =
      marginPercent.trim() === "" ? null : parseMarginPercentToBps(marginPercent.trim());
    if (marginPercent.trim() !== "" && parsedMargin === null) {
      setStatusMessage({
        kind: "error",
        text: "Product margin must be between 0% and 500%.",
      });
      return;
    }

    const parsedSortOrder = Number(sortOrder.trim());
    if (
      !Number.isInteger(parsedSortOrder) ||
      parsedSortOrder < -10000 ||
      parsedSortOrder > 100000
    ) {
      setStatusMessage({
        kind: "error",
        text: "Sort order must be an integer between -10,000 and 100,000.",
      });
      return;
    }

    setSavingProduct(true);
    try {
      await updateProduct(product.id, {
        customName: customName.trim() ? customName.trim() : null,
        customImageUrl,
        note: note.trim() ? note.trim() : null,
        defaultMarginBps: parsedMargin,
        isFeatured,
        isPublished,
        sortOrder: parsedSortOrder,
      });
      setStatusMessage({ kind: "success", text: "Product settings saved." });
    } catch (error) {
      setStatusMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "Failed to save product.",
      });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSyncOffers = async () => {
    setSyncingOffers(true);
    setStatusMessage(null);
    try {
      const run = await syncSupplier(product.primarySupplierCode, {
        scope: "CATEGORY_OFFERS",
        externalCategoryId: product.externalCategoryId,
        autoPublishNew: false,
      });
      setStatusMessage({
        kind: "success",
        text: `Synced ${run.offersUpserted} offers in 1 API call.`,
      });
    } catch (error) {
      setStatusMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "Offer sync failed.",
      });
    } finally {
      setSyncingOffers(false);
    }
  };

  const previewCoverUrl = customImageUrl ?? product.imageUrl ?? null;
  const parsedProductMarginForOffers =
    marginPercent.trim() === ""
      ? null
      : (parseMarginPercentToBps(marginPercent.trim()) ?? product.defaultMarginBps ?? null);

  return (
    <div className="flex max-h-[90vh] flex-col">
      {/* Header */}
      <div className="border-border flex items-center justify-between gap-4 border-b px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <CoverThumb
            imageUrl={previewCoverUrl}
            brand={product.brand}
            name={product.displayName}
            slug={product.slug}
            sizeClassName="size-12"
          />
          <div className="min-w-0">
            <h2 id="product-editor-title" className="truncate text-lg font-extrabold">
              {customName.trim() || product.name}
            </h2>
            <div className="text-muted-foreground flex flex-wrap items-center gap-2 font-mono text-xs">
              <span>{product.primarySupplierCode}</span>
              <span>·</span>
              <span>{product.externalCategoryId}</span>
              <span>·</span>
              <span>{product.region}</span>
            </div>
          </div>
        </div>

        <Button
          id="product-editor-close-btn"
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close product editor"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
        {statusMessage && (
          <div
            role="status"
            className={cn(
              "rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
              statusMessage.kind === "success"
                ? "border-instant/30 bg-instant-soft text-instant-foreground"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Cover Upload + Product Form */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[240px_1fr]">
          {/* Custom Cover Uploader */}
          <div className="space-y-3">
            <span className="text-foreground block text-xs font-bold uppercase">
              White-Label Cover
            </span>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={cn(
                "border-border bg-secondary/50 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-4 text-center transition-colors",
                dragOver && "border-primary bg-accent/50",
              )}
            >
              <CoverThumb
                imageUrl={previewCoverUrl}
                brand={product.brand}
                name={product.displayName}
                slug={product.slug}
                sizeClassName="size-24"
              />

              <input
                ref={fileInputRef}
                id="product-cover-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                onChange={handleFileInputChange}
                className="sr-only"
              />

              <div className="space-y-1">
                <p className="text-muted-foreground text-[11px]">
                  PNG, JPEG, WebP or AVIF (max 5 MB)
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <Button
                    id="product-cover-upload-btn"
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingCover}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingCover ? (
                      <Upload className="size-3.5 animate-pulse" />
                    ) : (
                      <ImagePlus className="size-3.5" />
                    )}
                    {uploadingCover ? "Uploading..." : "Upload Cover"}
                  </Button>
                  {customImageUrl && (
                    <Button
                      id="product-cover-reset-btn"
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setCustomImageUrl(null)}
                      aria-label="Reset custom cover"
                    >
                      <RotateCcw className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Metadata Fields */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="editor-custom-name"
                  className="text-foreground block text-xs font-semibold"
                >
                  Custom Storefront Title
                </label>
                <Input
                  id="editor-custom-name"
                  value={customName}
                  placeholder={product.name}
                  onChange={(e) => setCustomName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="editor-margin-percent"
                  className="text-foreground block text-xs font-semibold"
                >
                  Product Margin Override (%)
                </label>
                <Input
                  id="editor-margin-percent"
                  value={marginPercent}
                  placeholder={`Inherit supplier (${formatBpsToPercent(supplierDefaultMarginBps)}%)`}
                  onChange={(e) => setMarginPercent(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="editor-sort-order"
                  className="text-foreground block text-xs font-semibold"
                >
                  Sort Order
                </label>
                <Input
                  id="editor-sort-order"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="editor-product-note"
                className="text-foreground block text-xs font-semibold"
              >
                Storefront Delivery Note
              </label>
              <textarea
                id="editor-product-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Instructions shown to customers on the top-up page..."
                className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  id="editor-toggle-published"
                  type="button"
                  onClick={() => setIsPublished((prev) => !prev)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    isPublished
                      ? "border-instant/40 bg-instant-soft text-instant-foreground"
                      : "border-border bg-secondary text-muted-foreground",
                  )}
                >
                  {isPublished ? "Published on Storefront" : "Draft (Hidden)"}
                </button>

                <button
                  id="editor-toggle-featured"
                  type="button"
                  onClick={() => setIsFeatured((prev) => !prev)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    isFeatured
                      ? "border-coral/40 bg-coral-soft text-coral-foreground"
                      : "border-border bg-secondary text-muted-foreground",
                  )}
                >
                  <Star className={cn("size-3.5", isFeatured && "fill-current")} />
                  {isFeatured ? "Featured Spotlight" : "Not Featured"}
                </button>
              </div>

              <Button
                id="editor-save-product-btn"
                type="button"
                disabled={savingProduct}
                onClick={() => void handleSaveProduct()}
              >
                <Save className="size-3.5" />
                {savingProduct ? "Saving..." : "Save Product"}
              </Button>
            </div>
          </div>
        </div>

        {/* Offers Pricing Section */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                Offers & Selling Price Overrides ({product.offers?.length ?? 0})
              </h3>
              <p className="text-muted-foreground text-xs">
                Wholesale cost stays hidden; customers see the resolved MMK price.
              </p>
            </div>

            <Button
              id="editor-sync-offers-btn"
              type="button"
              variant="outline"
              size="sm"
              disabled={syncingOffers}
              onClick={() => void handleSyncOffers()}
            >
              <RefreshCw className={cn("size-3.5", syncingOffers && "animate-spin")} />
              <span>{syncingOffers ? "Syncing..." : "Sync Category Offers"}</span>
              <Badge variant="secondary" className="ml-1 font-mono text-[10px]">
                1 API call
              </Badge>
            </Button>
          </div>

          <div className="border-border overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="bg-muted/60 border-border text-muted-foreground border-b uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Offer</th>
                  <th className="px-3 py-2.5 font-semibold">Cost (USD)</th>
                  <th className="px-3 py-2.5 font-semibold">Live MMK</th>
                  <th className="px-3 py-2.5 font-semibold">Fixed MMK</th>
                  <th className="px-3 py-2.5 font-semibold">Margin %</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {(product.offers ?? []).length > 0 ? (
                  (product.offers ?? []).map((offer) => (
                    <OfferRowEditor
                      key={`${offer.id}-${offer.fixedSellingPriceMinor ?? "auto"}-${offer.marginBpsOverride ?? "inherit"}-${offer.isPublished}`}
                      offer={offer}
                      productDefaultMarginBps={parsedProductMarginForOffers}
                      supplierDefaultMarginBps={supplierDefaultMarginBps}
                      mmkRateScaled4={mmkRateScaled4}
                      mmkRoundingStep={mmkRoundingStep}
                      onSaveOffer={async (offerId, patch) => {
                        await updateOffer(offerId, patch);
                        setStatusMessage({
                          kind: "success",
                          text: `Saved offer pricing for ${offer.displayName}.`,
                        });
                      }}
                    />
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="text-muted-foreground px-4 py-8 text-center">
                      No offers synced yet for this game. Click &ldquo;Sync Category Offers&rdquo;
                      to fetch packages in 1 API call.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
