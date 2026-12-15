"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button, Input, Skeleton } from "@orinth/ui";
import type { ProductInputField } from "@orinth/types";
import { fetchPublicProductBySlug } from "@/lib/catalog-api";
import { formatMoney } from "@/lib/money";
import { useStorefrontCurrency } from "@/providers/currency-provider";
import { BrandArtwork } from "./brand-artwork";
import { Navbar } from "./navbar";
import { OfferChoiceCard } from "./offer-choice-card";

export interface GameDetailViewProps {
  slug: string;
}

export function GameDetailView({ slug }: GameDetailViewProps) {
  const { currency } = useStorefrontCurrency();
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [checkoutReadyBanner, setCheckoutReadyBanner] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["public-product-detail", slug, currency],
    queryFn: () => fetchPublicProductBySlug(slug, currency),
  });

  const product = detailQuery.data?.data ?? null;
  const source = detailQuery.data?.source ?? "preview";
  const offers = product?.offers ?? [];
  const activeOffer = offers.find((o) => o.id === selectedOfferId) ?? offers[0] ?? null;

  const resolveFieldValue = (field: ProductInputField): string => {
    const existing = fieldValues[field.key];
    if (existing !== undefined) return existing;
    if (field.type === "select" && field.options && field.options.length > 0) {
      return field.options[0]?.value ?? "";
    }
    return "";
  };

  const handleFieldChange = (key: string, value: string) => {
    setFieldValues((prev) => ({ ...prev, [key]: value }));
    setCheckoutReadyBanner(false);
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleContinue = () => {
    if (!product || !activeOffer) return;

    const nextErrors: Record<string, string> = {};
    for (const field of product.inputFields) {
      const value = resolveFieldValue(field).trim();
      if (field.required && value.length === 0) {
        nextErrors[field.key] = `${field.label} is required`;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setCheckoutReadyBanner(false);
      return;
    }

    setFieldErrors({});
    setCheckoutReadyBanner(true);
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 sm:px-6 lg:pb-16">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-2 rounded-xl px-2 py-1 text-sm font-semibold transition-colors outline-none focus-visible:ring-[3px]"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Storefront
          </Link>

          {source === "preview" && product && (
            <span className="border-border bg-secondary text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium">
              <span className="bg-coral size-1.5 rounded-full" aria-hidden="true" />
              Preview Mode
            </span>
          )}
        </div>

        {detailQuery.isPending ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              <Skeleton className="h-44 w-full rounded-2xl" />
              <Skeleton className="h-44 w-full rounded-2xl" />
              <Skeleton className="h-64 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        ) : !product ? (
          <div className="border-border bg-card flex flex-col items-center justify-center gap-4 rounded-2xl border px-6 py-16 text-center">
            <h1 className="text-foreground text-xl font-bold">Title not found</h1>
            <p className="text-muted-foreground max-w-md text-sm">
              This game or package is not published yet. Return to the storefront to browse
              available titles.
            </p>
            <Button asChild>
              <Link href="/">Browse all games</Link>
            </Button>
          </div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
            {/* Left Column: Header + Account Form + Package Grid */}
            <div className="flex flex-col gap-6">
              {/* Game Header Card */}
              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: "easeOut" }}
                className="border-border bg-card flex flex-col gap-5 rounded-2xl border p-5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="border-border/70 relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl border sm:w-44">
                  <BrandArtwork
                    imageUrl={product.imageUrl}
                    brand={product.brand}
                    name={product.name}
                    slug={product.slug}
                    productType={product.productType}
                    priority
                    sizes="(max-width: 640px) 100vw, 180px"
                  />
                </div>

                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground text-xs font-bold tracking-wider uppercase">
                      {product.brand}
                    </span>
                    <span className="border-border bg-secondary text-foreground rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase">
                      {product.region}
                    </span>
                    {product.deliveryMode === "INSTANT" && (
                      <span className="bg-instant-soft text-instant-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        <Zap className="text-instant size-3 fill-current" aria-hidden="true" />
                        Instant Delivery
                      </span>
                    )}
                  </div>

                  <h1 className="text-foreground text-2xl font-extrabold tracking-tight sm:text-3xl">
                    {product.name}
                  </h1>

                  {product.note && (
                    <div className="border-border bg-background text-muted-foreground flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed">
                      <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <p>{product.note}</p>
                    </div>
                  )}
                </div>
              </motion.section>

              {/* Step 1: Dynamic Player Account Fields */}
              <section className="border-border bg-card rounded-2xl border p-5 shadow-xs">
                <div className="mb-4 flex items-center gap-2.5">
                  <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full font-mono text-xs font-bold">
                    1
                  </span>
                  <div>
                    <h2 className="text-card-foreground text-base font-bold">
                      Enter Account Details
                    </h2>
                    <p className="text-muted-foreground text-xs">
                      Double-check your IDs before proceeding.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {product.inputFields.map((field) => {
                    const value = resolveFieldValue(field);
                    const errorMessage = fieldErrors[field.key];
                    const inputId = `field-${field.key}`;

                    return (
                      <div key={field.key} className="flex flex-col gap-1.5">
                        <label
                          htmlFor={inputId}
                          className="text-foreground flex items-center gap-1 text-xs font-semibold"
                        >
                          {field.label}
                          {field.required && <span className="text-coral">*</span>}
                        </label>

                        {field.type === "select" && field.options && field.options.length > 0 ? (
                          <select
                            id={inputId}
                            value={value}
                            onChange={(event) => handleFieldChange(field.key, event.target.value)}
                            aria-invalid={Boolean(errorMessage)}
                            className="border-input bg-card text-foreground focus-visible:border-primary focus-visible:ring-ring/25 h-11 w-full rounded-xl border px-3.5 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
                          >
                            {field.options.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <Input
                            id={inputId}
                            type={
                              field.type === "number" || field.type === "email"
                                ? field.type
                                : "text"
                            }
                            value={value}
                            onChange={(event) => handleFieldChange(field.key, event.target.value)}
                            placeholder={field.placeholder ?? `Enter ${field.label}`}
                            aria-invalid={Boolean(errorMessage)}
                          />
                        )}

                        {errorMessage && (
                          <p className="text-destructive flex items-center gap-1 text-xs font-medium">
                            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>{errorMessage}</span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Step 2: Select Package */}
              <section className="border-border bg-card rounded-2xl border p-5 shadow-xs">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full font-mono text-xs font-bold">
                      2
                    </span>
                    <div>
                      <h2 className="text-card-foreground text-base font-bold">Select Package</h2>
                      <p className="text-muted-foreground text-xs">
                        Prices shown in {currency} with instant fulfillment.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {offers.map((offer, index) => (
                    <OfferChoiceCard
                      key={offer.id}
                      offer={offer}
                      selected={activeOffer?.id === offer.id}
                      onSelect={(id) => {
                        setSelectedOfferId(id);
                        setCheckoutReadyBanner(false);
                      }}
                      popular={index === 1 || (offers.length === 1 && index === 0)}
                    />
                  ))}
                </div>
              </section>
            </div>

            {/* Right Sidebar: Sticky Order Summary */}
            <aside className="border-border bg-card sticky top-22 flex flex-col gap-4 rounded-2xl border p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-card-foreground text-base font-bold">Order Summary</h2>
                <span className="bg-instant-soft text-instant-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Protected
                </span>
              </div>

              <div className="border-border bg-background space-y-3 rounded-xl border p-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-xs">Game</span>
                  <span className="text-foreground truncate font-semibold">{product.name}</span>
                </div>

                {product.inputFields.map((field) => {
                  const val = resolveFieldValue(field).trim();
                  return (
                    <div key={field.key} className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground text-xs">{field.label}</span>
                      <span className="text-foreground font-mono text-xs font-semibold">
                        {val || "—"}
                      </span>
                    </div>
                  );
                })}

                <div className="border-border/70 flex items-center justify-between gap-2 border-t pt-2.5">
                  <span className="text-muted-foreground text-xs">Package</span>
                  <span className="text-foreground text-right font-semibold">
                    {activeOffer?.name ?? "None selected"}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between px-1">
                <span className="text-muted-foreground text-sm font-medium">Total</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={activeOffer ? `${activeOffer.id}-${activeOffer.price.currency}` : "none"}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="text-primary font-mono text-2xl font-extrabold tabular-nums"
                  >
                    {activeOffer ? formatMoney(activeOffer.price) : "—"}
                  </motion.span>
                </AnimatePresence>
              </div>

              <Button
                size="lg"
                onClick={handleContinue}
                disabled={!activeOffer}
                className="h-12 w-full rounded-xl text-sm font-bold shadow-xs"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                Continue to Payment
              </Button>

              <AnimatePresence>
                {checkoutReadyBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="bg-instant-soft text-instant-foreground flex items-start gap-2 rounded-xl p-3 text-xs leading-relaxed font-medium"
                  >
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>
                      Account &amp; package verified! Live payment checkout (KPay / WavePay /
                      Wallet) wires in Phase 4.
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="text-muted-foreground text-center text-[11px]">
                Instant automated delivery after payment confirmation.
              </p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
