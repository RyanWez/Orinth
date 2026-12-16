"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Crown,
  Gem,
  Gift,
  Info,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Wallet,
  Zap,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  cn,
} from "@orinth/ui";
import type { PaymentMethod, ProductInputField, PublicOfferDto } from "@orinth/types";
import { fetchPublicProductBySlug } from "@/lib/catalog-api";
import { formatMoney } from "@/lib/money";
import { createOrder, fetchCustomerWallet, fetchPaymentMethods } from "@/lib/order-api";
import { useStorefrontCurrency } from "@/providers/currency-provider";
import { BrandArtwork } from "./brand-artwork";
import { Navbar } from "./navbar";
import { OfferChoiceCard } from "./offer-choice-card";

export interface GameDetailViewProps {
  slug: string;
}

const PAYMENT_METHODS: ReadonlyArray<{
  method: PaymentMethod;
  title: string;
  subtitle: string;
  icon: typeof Smartphone;
}> = [
  {
    method: "KPAY",
    title: "KBZPay (KPay)",
    subtitle: "Transfer & upload slip",
    icon: Smartphone,
  },
  {
    method: "WAVEPAY",
    title: "WavePay",
    subtitle: "WaveMoney transfer + slip",
    icon: Smartphone,
  },
  {
    method: "WALLET",
    title: "Orinth Wallet",
    subtitle: "Instant wallet balance",
    icon: Wallet,
  },
];

const OFFER_GROUP_RANKS: Record<string, number> = {
  "First Top-Up Bonus": 10,
  "Passes & Memberships": 20,
  "Level Up Packages": 25,
  "Value & Special Packs": 30,
  Diamonds: 40,
  "UC Top-Up": 40,
  "Genesis Crystals": 40,
  Tokens: 40,
  "Valorant Points": 40,
  Gold: 40,
  Coins: 40,
  Packages: 40,
  "WOW Coins": 50,
};

interface OfferGroupSection {
  name: string;
  offers: PublicOfferDto[];
  rank: number;
  subtitle?: string;
  icon: typeof Sparkles;
  iconClass: string;
}

function getOfferGroupMeta(
  groupName: string,
  groupOffers: PublicOfferDto[],
): Omit<OfferGroupSection, "name" | "offers"> {
  if (groupName === "First Top-Up Bonus") {
    const hasDiamonds = groupOffers.some((offer) => /\bdiamonds?\b/i.test(offer.name));
    return {
      rank: OFFER_GROUP_RANKS[groupName] ?? 10,
      subtitle: hasDiamonds
        ? "Double Diamond bonus on first recharge per tier"
        : "First-time purchase bonus",
      icon: Sparkles,
      iconClass: "bg-coral-soft text-coral-foreground",
    };
  }

  if (groupName === "Passes & Memberships") {
    return {
      rank: OFFER_GROUP_RANKS[groupName] ?? 20,
      subtitle: "Weekly Pass, Elite Packs & subscriptions",
      icon: Crown,
      iconClass: "bg-accent text-accent-foreground",
    };
  }

  if (groupName === "Level Up Packages") {
    return {
      rank: OFFER_GROUP_RANKS[groupName] ?? 25,
      subtitle: "Milestone rewards unlocked by account level",
      icon: Gift,
      iconClass: "bg-instant-soft text-instant-foreground",
    };
  }

  if (groupName === "Value & Special Packs") {
    return {
      rank: OFFER_GROUP_RANKS[groupName] ?? 30,
      subtitle: "Curated bundles & upgrade materials",
      icon: Gift,
      iconClass: "bg-instant-soft text-instant-foreground",
    };
  }

  if (groupName === "WOW Coins") {
    return {
      rank: OFFER_GROUP_RANKS[groupName] ?? 50,
      subtitle: "World of Wonder creation coins",
      icon: Gem,
      iconClass: "bg-secondary text-foreground",
    };
  }

  if (groupName in OFFER_GROUP_RANKS) {
    return {
      rank: OFFER_GROUP_RANKS[groupName] ?? 40,
      icon: Gem,
      iconClass: "bg-secondary text-foreground",
    };
  }

  return {
    rank: 28,
    icon: Tag,
    iconClass: "bg-accent text-accent-foreground",
  };
}

function toTabDomId(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "group"
  );
}

export function GameDetailView({ slug }: GameDetailViewProps) {
  const router = useRouter();
  const { currency } = useStorefrontCurrency();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [tabSelection, setTabSelection] = useState<{ group: string; direction: number }>({
    group: "ALL",
    direction: 1,
  });
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod>("KPAY");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [contactPhone, setContactPhone] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["public-product-detail", slug, currency],
    queryFn: () => fetchPublicProductBySlug(slug, currency),
    placeholderData: keepPreviousData,
  });

  const mmkDetailQuery = useQuery({
    queryKey: ["public-product-detail", slug, "MMK"],
    queryFn: () => fetchPublicProductBySlug(slug, "MMK"),
    enabled: currency !== "MMK",
    placeholderData: keepPreviousData,
  });

  const paymentMethodsQuery = useQuery({
    queryKey: ["payment-methods"],
    queryFn: () => fetchPaymentMethods(),
  });

  const walletQuery = useQuery({
    queryKey: ["customer-wallet", currency],
    queryFn: () => fetchCustomerWallet(currency),
    placeholderData: keepPreviousData,
  });

  const product = detailQuery.data?.data ?? null;
  const source = detailQuery.data?.source ?? null;
  const offers = useMemo(() => product?.offers ?? [], [product?.offers]);
  const activeManualMethods = useMemo(
    () => paymentMethodsQuery.data?.data ?? [],
    [paymentMethodsQuery.data?.data],
  );
  const manualMethodSet = useMemo(
    () => new Set(activeManualMethods.map((item) => item.method)),
    [activeManualMethods],
  );

  const offerGroups = useMemo<OfferGroupSection[]>(() => {
    const groupedMap = new Map<string, PublicOfferDto[]>();
    for (const offer of offers) {
      const groupName = offer.group || "Packages";
      const list = groupedMap.get(groupName);
      if (list) {
        list.push(offer);
      } else {
        groupedMap.set(groupName, [offer]);
      }
    }

    return Array.from(groupedMap.entries())
      .map(([name, groupOffers]) => ({
        name,
        offers: groupOffers,
        ...getOfferGroupMeta(name, groupOffers),
      }))
      .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.name.localeCompare(b.name)));
  }, [offers]);

  const hasMultipleGroups = offerGroups.length > 1;
  const resolvedActiveGroup =
    hasMultipleGroups &&
    tabSelection.group !== "ALL" &&
    offerGroups.some((group) => group.name === tabSelection.group)
      ? tabSelection.group
      : "ALL";

  const visibleGroups = useMemo(
    () =>
      resolvedActiveGroup === "ALL"
        ? offerGroups
        : offerGroups.filter((group) => group.name === resolvedActiveGroup),
    [offerGroups, resolvedActiveGroup],
  );

  const groupTabs = useMemo(
    () =>
      hasMultipleGroups
        ? [
            { key: "ALL", label: "All", count: offers.length },
            ...offerGroups.map((group) => ({
              key: group.name,
              label: group.name,
              count: group.offers.length,
            })),
          ]
        : [],
    [hasMultipleGroups, offerGroups, offers.length],
  );

  const bestValueOfferId = useMemo(() => {
    if (offers.length === 0) return null;
    if (offers.length === 1) return offers[0]?.id ?? null;
    const featuredPass = offers.find((offer) =>
      /\b(weekly\s*(diamond\s*)?pass|welkin\s*moon|elite\s*pass\s*lv1-50)\b/i.test(offer.name),
    );
    if (featuredPass) return featuredPass.id;
    const primaryGroup =
      offerGroups.find((group) => group.rank === 40) ?? offerGroups[0] ?? undefined;
    return primaryGroup?.offers[1]?.id ?? offers[1]?.id ?? offers[0]?.id ?? null;
  }, [offers, offerGroups]);

  const activeOffer =
    offers.find((o) => o.id === selectedOfferId) ?? offerGroups[0]?.offers[0] ?? offers[0] ?? null;

  const isManualMyanmarMethod =
    selectedPaymentMethod === "KPAY" || selectedPaymentMethod === "WAVEPAY";
  const checkoutCurrency = isManualMyanmarMethod ? "MMK" : currency;
  const mmkMatchingOffer = useMemo(() => {
    if (!activeOffer || currency === "MMK") return activeOffer;
    return mmkDetailQuery.data?.data?.offers.find((o) => o.id === activeOffer.id) ?? null;
  }, [activeOffer, currency, mmkDetailQuery.data?.data?.offers]);
  const checkoutOffer = isManualMyanmarMethod ? (mmkMatchingOffer ?? activeOffer) : activeOffer;

  const selectGroupTab = (groupKey: string, buttonEl?: HTMLButtonElement | null) => {
    buttonEl?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const prevIndex = groupTabs.findIndex((tab) => tab.key === resolvedActiveGroup);
    const nextIndex = groupTabs.findIndex((tab) => tab.key === groupKey);
    const direction = nextIndex >= prevIndex ? 1 : -1;
    setTabSelection({ group: groupKey, direction });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleGroupTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (groupTabs.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % groupTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + groupTabs.length) % groupTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = groupTabs.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = groupTabs[nextIndex];
    const nextButton = tabButtonRefs.current[nextIndex];
    if (!nextTab || !nextButton) return;
    nextButton.focus();
    selectGroupTab(nextTab.key, nextButton);
  };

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
    setOrderError(null);
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handlePlaceOrder = async () => {
    if (!product || !activeOffer) return;
    setOrderError(null);

    const nextErrors: Record<string, string> = {};
    const targetAccount: Record<string, string> = {};

    for (const field of product.inputFields) {
      const value = resolveFieldValue(field).trim();
      if (field.required && value.length === 0) {
        nextErrors[field.key] = `${field.label} is required`;
      } else if (value.length > 0) {
        targetAccount[field.key] = value;
      }
    }

    const trimmedPhone = contactPhone.trim();
    if (trimmedPhone.length > 0 && trimmedPhone.length < 5) {
      nextErrors.contactPhone = "Contact phone must be at least 5 characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    if (
      isManualMyanmarMethod &&
      paymentMethodsQuery.isSuccess &&
      !manualMethodSet.has(selectedPaymentMethod)
    ) {
      setOrderError(
        `${selectedPaymentMethod} is currently unavailable. Please choose another method.`,
      );
      return;
    }

    setFieldErrors({});
    setSubmittingOrder(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `ord_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;

      const result = await createOrder(
        {
          offerId: activeOffer.id,
          quantity: 1,
          currency: checkoutCurrency,
          paymentMethod: selectedPaymentMethod,
          targetAccount,
          contactPhone: trimmedPhone ? trimmedPhone : undefined,
          channel: "WEB",
          idempotencyKey,
        },
        {
          productName: product.name,
          productSlug: product.slug,
          productType: product.productType,
          offer: checkoutOffer ?? activeOffer,
        },
      );

      const tokenQuery = result.data.trackingToken
        ? `?token=${encodeURIComponent(result.data.trackingToken)}`
        : "";
      router.push(`/orders/${encodeURIComponent(result.data.orderNumber)}${tokenQuery}`);
    } catch (error) {
      setOrderError(
        error instanceof Error ? error.message : "Could not place order. Please try again.",
      );
    } finally {
      setSubmittingOrder(false);
    }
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
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            {/* Left Column: Header + Account Form + Package Grid + Payment Method */}
            <div className="flex min-w-0 flex-col gap-6">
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
                          <Select
                            value={value || undefined}
                            onValueChange={(nextValue) => handleFieldChange(field.key, nextValue)}
                          >
                            <SelectTrigger
                              id={inputId}
                              aria-invalid={Boolean(errorMessage)}
                              className="bg-card h-11 rounded-xl px-3.5 text-sm"
                            >
                              <SelectValue
                                placeholder={field.placeholder ?? `Select ${field.label}`}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {field.options
                                .filter((option) => option.value !== "")
                                .map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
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

                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <label
                      htmlFor="checkout-contact-phone"
                      className="text-foreground text-xs font-semibold"
                    >
                      Contact Phone (Optional)
                    </label>
                    <Input
                      id="checkout-contact-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={contactPhone}
                      onChange={(event) => {
                        setContactPhone(event.target.value);
                        setOrderError(null);
                        if (fieldErrors.contactPhone) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.contactPhone;
                            return next;
                          });
                        }
                      }}
                      placeholder="09-XXX-XXX-XXX (for order updates)"
                      aria-invalid={Boolean(fieldErrors.contactPhone)}
                      aria-describedby={
                        fieldErrors.contactPhone ? "checkout-contact-phone-error" : undefined
                      }
                    />
                    {fieldErrors.contactPhone && (
                      <p
                        id="checkout-contact-phone-error"
                        className="text-destructive flex items-center gap-1 text-xs font-medium"
                      >
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.contactPhone}</span>
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Step 2: Select Package */}
              <section className="border-border bg-card min-w-0 rounded-2xl border p-4 shadow-xs sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold">
                      2
                    </span>
                    <div>
                      <h2 className="text-card-foreground text-base font-bold">Select Package</h2>
                      <p className="text-muted-foreground text-xs">
                        Prices shown in {currency} with instant fulfillment.
                      </p>
                    </div>
                  </div>
                  <span className="bg-secondary text-muted-foreground shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums">
                    {offers.length} {offers.length === 1 ? "package" : "packages"}
                  </span>
                </div>

                {offers.length === 0 ? (
                  <div className="border-border text-muted-foreground rounded-xl border border-dashed px-4 py-8 text-center text-xs font-medium">
                    No packages are currently available for this title.
                  </div>
                ) : hasMultipleGroups ? (
                  <>
                    <LayoutGroup id="storefront-package-groups">
                      <motion.div
                        layoutScroll
                        role="tablist"
                        aria-label="Package categories"
                        className="orinth-tab-scroller mb-3 flex w-full max-w-full min-w-0 items-center gap-1.5 pb-1"
                      >
                        {groupTabs.map((tab, index) => {
                          const isActive = resolvedActiveGroup === tab.key;
                          const domId = `package-group-tab-${toTabDomId(tab.key)}`;
                          return (
                            <button
                              key={tab.key}
                              ref={(el) => {
                                tabButtonRefs.current[index] = el;
                              }}
                              id={domId}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              tabIndex={isActive ? 0 : -1}
                              onKeyDown={(event) => handleGroupTabKeyDown(event, index)}
                              onClick={(event) => selectGroupTab(tab.key, event.currentTarget)}
                              className={cn(
                                "focus-visible:ring-ring/50 relative inline-flex shrink-0 cursor-pointer snap-start items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-[3px]",
                                isActive
                                  ? "border-primary text-primary-foreground"
                                  : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {isActive && (
                                <motion.span
                                  layoutId="storefront-offer-group-pill"
                                  transition={{
                                    type: "spring",
                                    stiffness: 300,
                                    damping: 30,
                                    mass: 0.85,
                                  }}
                                  className="bg-primary border-primary absolute inset-0 rounded-full border shadow-xs"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="relative z-10">{tab.label}</span>
                              <span
                                className={cn(
                                  "relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums transition-colors duration-200",
                                  isActive
                                    ? "bg-primary-foreground/20 text-primary-foreground"
                                    : "bg-background/80 text-muted-foreground",
                                )}
                              >
                                {tab.count}
                              </span>
                            </button>
                          );
                        })}
                      </motion.div>
                    </LayoutGroup>

                    <div
                      ref={scrollContainerRef}
                      id="package-scroll-container"
                      role="tabpanel"
                      aria-labelledby={`package-group-tab-${toTabDomId(resolvedActiveGroup)}`}
                      className="max-h-[380px] overflow-y-auto overscroll-contain pr-1 sm:max-h-[460px] sm:pr-1.5"
                    >
                      <motion.div
                        key={resolvedActiveGroup}
                        initial={{ opacity: 0, x: tabSelection.direction * 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-4"
                      >
                        {visibleGroups.map((group) => {
                          const GroupIcon = group.icon;
                          return (
                            <div key={group.name} className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2 px-0.5">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={cn(
                                      "flex size-6 shrink-0 items-center justify-center rounded-lg",
                                      group.iconClass,
                                    )}
                                    aria-hidden="true"
                                  >
                                    <GroupIcon className="size-3.5" />
                                  </span>
                                  <div className="min-w-0">
                                    <h3 className="text-foreground truncate text-xs font-bold sm:text-sm">
                                      {group.name}
                                    </h3>
                                    {group.subtitle && (
                                      <p className="text-muted-foreground truncate text-[11px]">
                                        {group.subtitle}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span className="bg-secondary text-muted-foreground shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums">
                                  {group.offers.length}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
                                {group.offers.map((offer) => (
                                  <OfferChoiceCard
                                    key={offer.id}
                                    offer={offer}
                                    selected={activeOffer?.id === offer.id}
                                    onSelect={(id) => {
                                      setSelectedOfferId(id);
                                      setOrderError(null);
                                    }}
                                    popular={offer.id === bestValueOfferId}
                                  />
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </motion.div>
                    </div>

                    {visibleGroups.reduce((sum, group) => sum + group.offers.length, 0) > 6 && (
                      <p className="text-muted-foreground mt-2.5 text-center text-[11px] font-medium">
                        Scroll inside packages to see all{" "}
                        {visibleGroups.reduce((sum, group) => sum + group.offers.length, 0)} options
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      ref={scrollContainerRef}
                      id="package-scroll-container"
                      className="max-h-[340px] overflow-y-auto overscroll-contain pr-1 sm:max-h-[420px] sm:pr-1.5"
                    >
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
                        {offers.map((offer) => (
                          <OfferChoiceCard
                            key={offer.id}
                            offer={offer}
                            selected={activeOffer?.id === offer.id}
                            onSelect={(id) => {
                              setSelectedOfferId(id);
                              setOrderError(null);
                            }}
                            popular={offer.id === bestValueOfferId}
                          />
                        ))}
                      </div>
                    </div>

                    {offers.length > 6 && (
                      <p className="text-muted-foreground mt-2.5 text-center text-[11px] font-medium">
                        Scroll inside packages to see all {offers.length} options
                      </p>
                    )}
                  </>
                )}
              </section>

              {/* Step 3: Payment Method */}
              <section className="border-border bg-card rounded-2xl border p-5 shadow-xs">
                <div className="mb-4 flex items-center gap-2.5">
                  <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full font-mono text-xs font-bold">
                    3
                  </span>
                  <div>
                    <h2 className="text-card-foreground text-base font-bold">
                      Choose Payment Method
                    </h2>
                    <p className="text-muted-foreground text-xs">
                      Transfer via KPay / WavePay and upload your slip, or pay immediately via
                      Orinth Wallet.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {PAYMENT_METHODS.map((pm) => {
                    const Icon = pm.icon;
                    const isMethodUnavailable =
                      (pm.method === "KPAY" || pm.method === "WAVEPAY") &&
                      paymentMethodsQuery.isSuccess &&
                      !manualMethodSet.has(pm.method);

                    const walletBalanceText =
                      pm.method === "WALLET" && walletQuery.data?.data
                        ? `Balance: ${formatMoney({
                            amountMinor: walletQuery.data.data.account.balanceMinor,
                            currency: walletQuery.data.data.account.currency,
                          })}`
                        : pm.method === "WALLET" && walletQuery.data?.unauthenticated
                          ? "Sign-in required"
                          : isMethodUnavailable
                            ? "Temporarily unavailable"
                            : pm.subtitle;

                    return (
                      <label
                        key={pm.method}
                        htmlFor={`payment-method-${pm.method.toLowerCase()}`}
                        className={cn(
                          "orinth-choice-card bg-card flex items-start gap-3 rounded-xl p-3.5",
                          isMethodUnavailable ? "cursor-not-allowed opacity-55" : "cursor-pointer",
                        )}
                      >
                        <input
                          id={`payment-method-${pm.method.toLowerCase()}`}
                          type="radio"
                          name="paymentMethod"
                          value={pm.method}
                          disabled={isMethodUnavailable}
                          checked={selectedPaymentMethod === pm.method}
                          onChange={() => {
                            if (isMethodUnavailable) return;
                            setSelectedPaymentMethod(pm.method);
                            setOrderError(null);
                          }}
                          className="sr-only"
                        />
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-lg",
                            selectedPaymentMethod === pm.method
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-muted-foreground",
                          )}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-foreground text-sm font-bold">{pm.title}</p>
                          <p className="text-muted-foreground mt-0.5 text-xs">
                            {walletBalanceText}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right Sidebar: Sticky Order Summary */}
            <aside className="border-border bg-card sticky top-22 flex min-w-0 flex-col gap-4 rounded-2xl border p-5 shadow-xs">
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

                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-xs">Payment</span>
                  <span className="text-foreground font-mono text-xs font-semibold">
                    {selectedPaymentMethod}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between px-1">
                <span className="text-muted-foreground text-sm font-medium">Total</span>
                <div className="text-right">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={
                        checkoutOffer
                          ? `${checkoutOffer.id}-${checkoutOffer.price.currency}`
                          : "none"
                      }
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="text-primary block font-mono text-2xl font-extrabold tabular-nums"
                    >
                      {checkoutOffer ? formatMoney(checkoutOffer.price) : "—"}
                    </motion.span>
                  </AnimatePresence>
                  {isManualMyanmarMethod &&
                    currency !== "MMK" &&
                    activeOffer &&
                    mmkMatchingOffer && (
                      <span className="text-muted-foreground block font-mono text-[11px]">
                        Settled in MMK (~{formatMoney(activeOffer.price)})
                      </span>
                    )}
                </div>
              </div>

              {orderError && (
                <div
                  role="alert"
                  className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{orderError}</span>
                </div>
              )}

              <Button
                id="checkout-place-order-btn"
                size="lg"
                onClick={() => void handlePlaceOrder()}
                disabled={!activeOffer || submittingOrder}
                className="h-12 w-full rounded-xl text-sm font-bold shadow-xs"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                {submittingOrder
                  ? "Creating Order..."
                  : selectedPaymentMethod === "WALLET"
                    ? "Pay with Wallet & Deliver"
                    : "Place Order & Upload Slip"}
              </Button>

              <p className="text-muted-foreground text-center text-[11px]">
                {selectedPaymentMethod === "WALLET"
                  ? "Instant automated delivery right after wallet debit."
                  : "Receive KPay / WavePay transfer details on the next screen."}
              </p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
