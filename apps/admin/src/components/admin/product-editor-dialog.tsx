"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Star,
  Upload,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { Badge, Button, Input, useToast, cn } from "@orinth/ui";
import type { AdminOfferDto, AdminProductDto, CurrencyCode } from "@orinth/types";
import { closeAnimatedDialog } from "@/lib/dialog-motion";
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
  groupNameInput: string;
}

function OfferRowEditor({
  offer,
  selected,
  togglingVisibility,
  onToggleSelect,
  onTogglePublish,
  productDefaultMarginBps,
  supplierDefaultMarginBps,
  mmkRateScaled4,
  mmkRoundingStep,
  onSaveOffer,
}: {
  offer: AdminOfferDto;
  selected: boolean;
  togglingVisibility: boolean;
  onToggleSelect: (offerId: string) => void;
  onTogglePublish: (offer: AdminOfferDto) => Promise<void>;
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
      groupName: string | null;
    },
  ) => Promise<void>;
}) {
  const initialFixedMmk =
    offer.fixedSellingPriceMinor !== null && offer.fixedSellingCurrency === "MMK"
      ? String(offer.fixedSellingPriceMinor)
      : "";
  const initialMarginPercent =
    offer.marginBpsOverride !== null ? formatBpsToPercent(offer.marginBpsOverride) : "";
  const initialGroupName = offer.groupName ?? "";

  const [draft, setDraft] = useState<OfferDraftRow>(() => ({
    fixedMmkInput: initialFixedMmk,
    marginPercentInput: initialMarginPercent,
    groupNameInput: initialGroupName,
  }));
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const hasDirtyChanges =
    draft.fixedMmkInput !== initialFixedMmk ||
    draft.marginPercentInput !== initialMarginPercent ||
    draft.groupNameInput.trim() !== initialGroupName;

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

    const trimmedGroupName = draft.groupNameInput.trim();
    if (trimmedGroupName.length > 80) {
      setRowError("Group name must be 80 characters or fewer.");
      return;
    }

    setSaving(true);
    try {
      await onSaveOffer(offer.id, {
        fixedSellingPriceMinor: parsedFixedMmk,
        fixedSellingCurrency: parsedFixedMmk !== null ? "MMK" : null,
        marginBpsOverride: parsedMarginBps,
        groupName: trimmedGroupName ? trimmedGroupName : null,
      });
    } catch (error) {
      setRowError(error instanceof Error ? error.message : "Failed to save offer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr
      className={cn(
        "border-border/70 border-b align-top transition-opacity last:border-0",
        !offer.isPublished && "opacity-65",
      )}
    >
      <td className="px-3 py-3.5 text-center">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(offer.id)}
          aria-label={`Select ${offer.displayName}`}
          className="accent-primary size-4 cursor-pointer rounded"
        />
      </td>
      <td className="px-3 py-3">
        <div className="space-y-1">
          <p className="text-foreground text-xs font-semibold">{offer.displayName}</p>
          <p className="text-muted-foreground font-mono text-[11px]">{offer.externalOfferId}</p>
          <Badge
            variant={offer.groupName ? "default" : "secondary"}
            className="font-sans text-[10px] font-medium"
          >
            {offer.resolvedGroup}
            {offer.groupName ? " · Custom" : ""}
          </Badge>
          {rowError && <p className="text-destructive text-[11px]">{rowError}</p>}
        </div>
      </td>
      <td className="px-3 py-3">
        <Input
          aria-label={`Package group override for ${offer.displayName}`}
          placeholder={offer.resolvedGroup}
          value={draft.groupNameInput}
          onChange={(e) => setDraft((prev) => ({ ...prev, groupNameInput: e.target.value }))}
          className="h-8 w-44 text-xs"
        />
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
          className="h-8 w-24 font-mono text-xs"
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
          id={`toggle-offer-visibility-${offer.externalOfferId}`}
          type="button"
          disabled={togglingVisibility || saving}
          onClick={() => void onTogglePublish(offer)}
          title={offer.isPublished ? "Click to pause and hide on storefront" : "Click to activate"}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-[transform,color,background-color] duration-150 disabled:opacity-50 motion-safe:active:scale-[0.95]",
            offer.isPublished
              ? "bg-instant-soft text-instant-foreground hover:brightness-95"
              : "bg-secondary text-muted-foreground hover:text-foreground",
          )}
        >
          {togglingVisibility ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : offer.isPublished ? (
            <Eye className="size-3" aria-hidden="true" />
          ) : (
            <EyeOff className="size-3" aria-hidden="true" />
          )}
          {offer.isPublished ? "Active" : "Paused"}
        </button>
      </td>
      <td className="px-3 py-3 text-right">
        <Button
          type="button"
          size="sm"
          variant={hasDirtyChanges ? "default" : "outline"}
          disabled={saving || togglingVisibility}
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

  const requestClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onClose();
      return;
    }
    void closeAnimatedDialog(dialog, onClose);
  };

  return (
    <dialog
      ref={dialogRef}
      id="product-editor-dialog"
      aria-labelledby="product-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          requestClose();
        }
      }}
      className="orinth-dialog bg-card text-foreground border-border m-auto max-h-[90vh] w-[min(96vw,58rem)] overflow-hidden rounded-2xl border p-0 shadow-2xl"
    >
      {product && (
        <ProductEditorContent key={product.id} product={product} onClose={requestClose} />
      )}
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
  const toast = useToast();

  const {
    suppliers,
    exchangeRates,
    updateProduct,
    updateOffer,
    bulkUpdateOffersVisibility,
    syncSupplier,
    uploadCustomCover,
    importCoverFromUrl,
  } = useAdminWorkspace();

  const [customName, setCustomName] = useState(() => product.customName ?? "");
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(() => product.customImageUrl);
  const [coverInputMode, setCoverInputMode] = useState<"upload" | "link">("upload");
  const [coverLinkInput, setCoverLinkInput] = useState("");
  const [note, setNote] = useState(() => product.note ?? "");
  const [marginPercent, setMarginPercent] = useState(() =>
    product.defaultMarginBps !== null ? formatBpsToPercent(product.defaultMarginBps) : "",
  );
  const [sortOrder, setSortOrder] = useState(() => String(product.sortOrder));
  const [isFeatured, setIsFeatured] = useState(() => product.isFeatured);
  const [isPublished, setIsPublished] = useState(() => product.isPublished);

  const [dragOver, setDragOver] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [syncingOffers, setSyncingOffers] = useState(false);

  const [offerSearch, setOfferSearch] = useState("");
  const [offerVisibilityFilter, setOfferVisibilityFilter] = useState<"ALL" | "ACTIVE" | "PAUSED">(
    "ALL",
  );
  const [selectedOfferIds, setSelectedOfferIds] = useState<Set<string>>(() => new Set());
  const [togglingOfferId, setTogglingOfferId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const mmkRate = exchangeRates.find((r) => r.quoteCurrency === "MMK");
  const mmkRateScaled4 = mmkRate?.rateScaled4 ?? 45_000_000;
  const mmkRoundingStep = mmkRate?.roundingStepMinor ?? 50;

  const supplierDefaultMarginBps =
    suppliers.find((s) => s.code === product.primarySupplierCode)?.defaultMarginBps ?? 500;

  const allOffers = useMemo(() => product.offers ?? [], [product.offers]);
  const activeOfferCount = useMemo(
    () => allOffers.filter((offer) => offer.isPublished).length,
    [allOffers],
  );
  const pausedOfferCount = allOffers.length - activeOfferCount;

  const filteredOffers = useMemo(() => {
    const q = offerSearch.trim().toLowerCase();
    return allOffers.filter((offer) => {
      if (offerVisibilityFilter === "ACTIVE" && !offer.isPublished) return false;
      if (offerVisibilityFilter === "PAUSED" && offer.isPublished) return false;
      if (q) {
        const hay =
          `${offer.displayName} ${offer.name} ${offer.externalOfferId} ${offer.resolvedGroup}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allOffers, offerSearch, offerVisibilityFilter]);

  const allVisibleSelected =
    filteredOffers.length > 0 && filteredOffers.every((offer) => selectedOfferIds.has(offer.id));

  const toggleSelectOffer = (offerId: string) => {
    setSelectedOfferIds((prev) => {
      const next = new Set(prev);
      if (next.has(offerId)) {
        next.delete(offerId);
      } else {
        next.add(offerId);
      }
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedOfferIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const offer of filteredOffers) {
          next.delete(offer.id);
        }
      } else {
        for (const offer of filteredOffers) {
          next.add(offer.id);
        }
      }
      return next;
    });
  };

  const handleToggleSingleOffer = async (offer: AdminOfferDto) => {
    setTogglingOfferId(offer.id);
    const nextPublished = !offer.isPublished;
    try {
      await updateOffer(offer.id, { isPublished: nextPublished });
      toast.success(
        nextPublished ? `Activated ${offer.displayName}.` : `Paused & hidden ${offer.displayName}.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update offer visibility.");
    } finally {
      setTogglingOfferId(null);
    }
  };

  const handleBulkVisibility = async (isPublishedTarget: boolean, offerIds?: string[]) => {
    setBulkBusy(true);
    try {
      const updated = await bulkUpdateOffersVisibility(product.id, {
        isPublished: isPublishedTarget,
        ...(offerIds && offerIds.length > 0 ? { offerIds } : {}),
      });
      if (offerIds && offerIds.length > 0) {
        setSelectedOfferIds(new Set());
      }
      const totalUpdated = offerIds
        ? offerIds.length
        : (updated.offers?.length ?? allOffers.length);
      toast.success(
        isPublishedTarget
          ? `Activated ${totalUpdated} packages.`
          : `Paused & hidden ${totalUpdated} packages.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Bulk update failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    setUploadingCover(true);
    try {
      const uploaded = await uploadCustomCover(file);
      setCustomImageUrl(uploaded.url);
      toast.success(
        `Uploaded white-label cover (${Math.round(uploaded.size / 1024)} KB). Click Save Product to publish.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Cover upload failed.");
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

  const handleImportFromUrl = async () => {
    const trimmed = coverLinkInput.trim();
    if (!trimmed) {
      toast.error("Enter a direct HTTPS image URL to mirror into Orinth storage.");
      return;
    }

    setImportingUrl(true);
    try {
      const imported = await importCoverFromUrl(trimmed, product.slug);
      setCustomImageUrl(imported.url);
      setCoverLinkInput("");
      toast.success(
        `Mirrored to Orinth white-label storage (${Math.round(imported.size / 1024)} KB). Click Save Product to publish.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to import image from URL.");
    } finally {
      setImportingUrl(false);
    }
  };

  const handleSaveProduct = async () => {
    const parsedMargin =
      marginPercent.trim() === "" ? null : parseMarginPercentToBps(marginPercent.trim());
    if (marginPercent.trim() !== "" && parsedMargin === null) {
      toast.error("Product margin must be between 0% and 500%.");
      return;
    }

    const parsedSortOrder = Number(sortOrder.trim());
    if (
      !Number.isInteger(parsedSortOrder) ||
      parsedSortOrder < -10000 ||
      parsedSortOrder > 100000
    ) {
      toast.error("Sort order must be an integer between -10,000 and 100,000.");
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
      toast.success("Product settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save product.");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSyncOffers = async () => {
    setSyncingOffers(true);
    try {
      const run = await syncSupplier(product.primarySupplierCode, {
        scope: "CATEGORY_OFFERS",
        externalCategoryId: product.externalCategoryId,
        autoPublishNew: false,
      });
      toast.success(`Synced ${run.offersUpserted} offers in 1 API call.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Offer sync failed.");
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
        {/* Cover Upload + Product Form */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[240px_1fr]">
          {/* Custom Cover Uploader */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-foreground block text-xs font-bold uppercase">
                White-Label Cover
              </span>
              {customImageUrl && (
                <Button
                  id="product-cover-reset-btn"
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setCustomImageUrl(null)}
                  className="h-6 px-2 text-[11px]"
                >
                  <RotateCcw className="size-3" />
                  Reset
                </Button>
              )}
            </div>

            <div
              role="group"
              aria-label="Cover import method"
              className="border-border bg-secondary grid grid-cols-2 rounded-full border p-0.5"
            >
              {(["upload", "link"] as const).map((mode) => {
                const active = coverInputMode === mode;
                return (
                  <button
                    key={mode}
                    id={`product-cover-mode-${mode}`}
                    type="button"
                    onClick={() => setCoverInputMode(mode)}
                    className={cn(
                      "relative cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                      active
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="cover-source-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        className="bg-primary absolute inset-0 rounded-full shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center justify-center gap-1">
                      {mode === "upload" ? (
                        <Upload className="size-3" aria-hidden="true" />
                      ) : (
                        <Link2 className="size-3" aria-hidden="true" />
                      )}
                      {mode === "upload" ? "Upload File" : "From Link"}
                    </span>
                  </button>
                );
              })}
            </div>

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

              {coverInputMode === "upload" ? (
                <div className="space-y-1.5">
                  <p className="text-muted-foreground text-[11px]">
                    PNG, JPEG, WebP or AVIF (max 5 MB)
                  </p>
                  <Button
                    id="product-cover-upload-btn"
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingCover || importingUrl}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingCover ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="size-3.5" />
                    )}
                    {uploadingCover ? "Uploading..." : "Upload Cover"}
                  </Button>
                </div>
              ) : (
                <div className="w-full space-y-2 text-left">
                  <label htmlFor="product-cover-url-input" className="sr-only">
                    Image URL
                  </label>
                  <Input
                    id="product-cover-url-input"
                    type="url"
                    value={coverLinkInput}
                    onChange={(e) => setCoverLinkInput(e.target.value)}
                    placeholder="https://example.com/game-cover.jpg"
                    className="h-8 text-xs"
                  />
                  <Button
                    id="product-cover-import-url-btn"
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={importingUrl || uploadingCover}
                    onClick={() => void handleImportFromUrl()}
                    className="w-full"
                  >
                    {importingUrl ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Link2 className="size-3.5" />
                    )}
                    {importingUrl ? "Mirroring..." : "Import Cover"}
                  </Button>
                  <p className="text-muted-foreground text-center text-[10px] leading-tight">
                    Downloaded & stored on Orinth servers — external link never exposed.
                  </p>
                </div>
              )}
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

        {/* Offers Pricing & Curation Section */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight">
                  Offers & Selling Price Overrides ({allOffers.length})
                </h3>
                <Badge
                  variant="secondary"
                  className="bg-instant-soft text-instant-foreground font-mono text-[10px]"
                >
                  Active: {activeOfferCount}
                </Badge>
                <Badge variant="outline" className="font-mono text-[10px]">
                  Paused: {pausedOfferCount}
                </Badge>
              </div>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Click any Active/Paused pill to hide unwanted packages immediately, or bulk pause
                below.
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

          {allOffers.length > 0 && (
            <div className="border-border bg-secondary/40 flex flex-col gap-2.5 rounded-xl border p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-52">
                  <Search
                    className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    id="offer-search-input"
                    value={offerSearch}
                    onChange={(e) => setOfferSearch(e.target.value)}
                    placeholder="Search packages or groups..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter offers by visibility"
                  className="border-border bg-background inline-flex rounded-full border p-0.5"
                >
                  {(["ALL", "ACTIVE", "PAUSED"] as const).map((status) => {
                    const active = offerVisibilityFilter === status;
                    return (
                      <button
                        key={status}
                        id={`offer-filter-${status.toLowerCase()}`}
                        type="button"
                        onClick={() => setOfferVisibilityFilter(status)}
                        className={cn(
                          "relative cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                          active
                            ? "text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="offer-visibility-filter-pill"
                            transition={{ type: "spring", stiffness: 460, damping: 34 }}
                            className="bg-primary absolute inset-0 rounded-full shadow-xs"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">
                          {status === "ALL" ? "All" : status === "ACTIVE" ? "Active" : "Paused"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedOfferIds.size > 0 && (
                  <>
                    <Button
                      id="offers-activate-selected-btn"
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkVisibility(true, Array.from(selectedOfferIds))}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <Eye className="size-3" />
                      Activate ({selectedOfferIds.size})
                    </Button>
                    <Button
                      id="offers-pause-selected-btn"
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkVisibility(false, Array.from(selectedOfferIds))}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <EyeOff className="size-3" />
                      Pause ({selectedOfferIds.size})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={bulkBusy}
                      onClick={() => setSelectedOfferIds(new Set())}
                      className="h-7 px-2 text-[11px]"
                    >
                      Clear
                    </Button>
                  </>
                )}

                <Button
                  id="offers-pause-all-btn"
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={bulkBusy || activeOfferCount === 0}
                  onClick={() => void handleBulkVisibility(false)}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <EyeOff className="size-3" />
                  Pause All
                </Button>
                <Button
                  id="offers-activate-all-btn"
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={bulkBusy || pausedOfferCount === 0}
                  onClick={() => void handleBulkVisibility(true)}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <Eye className="size-3" />
                  Activate All
                </Button>
              </div>
            </div>
          )}

          <div className="border-border max-h-[360px] overflow-auto overscroll-contain rounded-xl border">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="bg-muted/95 border-border text-muted-foreground sticky top-0 z-10 border-b uppercase backdrop-blur-xs">
                <tr>
                  <th className="w-10 px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={filteredOffers.length === 0}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all visible packages"
                      className="accent-primary size-4 cursor-pointer rounded"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Offer</th>
                  <th className="px-3 py-2.5 font-semibold">Group</th>
                  <th className="px-3 py-2.5 font-semibold">Cost (USD)</th>
                  <th className="px-3 py-2.5 font-semibold">Live MMK</th>
                  <th className="px-3 py-2.5 font-semibold">Fixed MMK</th>
                  <th className="px-3 py-2.5 font-semibold">Margin %</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredOffers.length > 0 ? (
                  filteredOffers.map((offer) => (
                    <OfferRowEditor
                      key={`${offer.id}-${offer.groupName ?? "auto"}-${offer.fixedSellingPriceMinor ?? "auto"}-${offer.marginBpsOverride ?? "inherit"}-${offer.isPublished}`}
                      offer={offer}
                      selected={selectedOfferIds.has(offer.id)}
                      togglingVisibility={togglingOfferId === offer.id}
                      onToggleSelect={toggleSelectOffer}
                      onTogglePublish={handleToggleSingleOffer}
                      productDefaultMarginBps={parsedProductMarginForOffers}
                      supplierDefaultMarginBps={supplierDefaultMarginBps}
                      mmkRateScaled4={mmkRateScaled4}
                      mmkRoundingStep={mmkRoundingStep}
                      onSaveOffer={async (offerId, patch) => {
                        await updateOffer(offerId, patch);
                        toast.success(`Saved offer settings for ${offer.displayName}.`);
                      }}
                    />
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} className="text-muted-foreground px-4 py-8 text-center">
                      {allOffers.length > 0
                        ? "No offers match your current filter."
                        : 'No offers synced yet for this game. Click "Sync Category Offers" to fetch packages in 1 API call.'}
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
