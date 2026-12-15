"use client";

import Link from "next/link";
import { ArrowUpRight, Search, ShieldCheck, Sparkles, X, Zap } from "lucide-react";
import { Input } from "@orinth/ui";
import type { PublicProductSummaryDto } from "@orinth/types";
import { formatMoney } from "@/lib/money";
import { BrandArtwork } from "./brand-artwork";

export interface HeroSpotlightProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  featuredProducts: PublicProductSummaryDto[];
}

export function HeroSpotlight({
  searchQuery,
  onSearchChange,
  featuredProducts,
}: HeroSpotlightProps) {
  const quickLaunch = featuredProducts.slice(0, 3);

  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 pb-4 sm:px-6">
      <div className="border-border bg-card grid items-center gap-6 rounded-2xl border p-4 shadow-xs sm:p-7 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8">
        {/* Left: Crisp Hero Copy + Live Search (min-w-0 prevents grid blowout on 390px viewports) */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-instant-soft text-instant-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
              <span className="bg-instant size-1.5 rounded-full" aria-hidden="true" />
              Instant Automated Delivery
            </span>
            <span className="border-border bg-secondary text-muted-foreground rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium">
              MMK &amp; USD
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="text-foreground text-3xl font-extrabold tracking-tight sm:text-4xl">
              Power up your game in seconds.
            </h1>
            <p className="text-muted-foreground max-w-xl text-sm leading-relaxed sm:text-base">
              Pick your title, enter your Player ID, and receive direct currency &amp; memberships
              at transparent prices — built for speed and clarity.
            </p>
          </div>

          <div className="relative w-full max-w-lg pt-1">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 pt-0.5"
              aria-hidden="true"
            />
            <Input
              type="text"
              inputMode="search"
              role="searchbox"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search Mobile Legends, PUBG, Honor of Kings..."
              aria-label="Search games and top-up titles"
              className="bg-background pr-10 pl-10"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search query"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1 transition-colors"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="text-instant size-3.5" aria-hidden="true" />
              Direct UID Top-Up
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="text-primary size-3.5" aria-hidden="true" />
              Verified Suppliers
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="text-coral size-3.5" aria-hidden="true" />
              Zero Hidden Fees
            </span>
          </div>
        </div>

        {/* Right: Top-3 Featured Quick-Launch Deck */}
        <div className="border-border bg-background flex min-w-0 flex-col gap-2.5 rounded-2xl border p-3.5 sm:p-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-muted-foreground text-xs font-bold tracking-wider uppercase">
              Quick Launch
            </span>
            <span className="bg-coral-soft text-coral-foreground rounded-full px-2.5 py-0.5 text-[11px] font-bold">
              Hot Picks
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {quickLaunch.length > 0 ? (
              quickLaunch.map((product) => (
                <Link
                  key={product.id}
                  href={`/games/${product.slug}`}
                  className="group border-border bg-card hover:border-primary/40 hover:bg-surface-elevated/60 focus-visible:ring-ring/50 flex items-center gap-3 rounded-xl border p-2 transition-[border-color,background-color,transform] duration-200 outline-none focus-visible:ring-[3px] active:scale-[0.99]"
                >
                  <div className="border-border/70 relative size-13 shrink-0 overflow-hidden rounded-lg border">
                    <BrandArtwork
                      imageUrl={product.imageUrl}
                      brand={product.brand}
                      name={product.name}
                      slug={product.slug}
                      productType={product.productType}
                      compact
                      sizes="64px"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-foreground truncate text-sm font-bold">{product.name}</p>
                      {product.deliveryMode === "INSTANT" && (
                        <Zap
                          className="text-instant size-3.5 shrink-0 fill-current"
                          aria-label="Instant delivery"
                        />
                      )}
                    </div>
                    <p className="text-muted-foreground truncate text-xs">
                      {product.offerCount} packages · {product.region}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-right">
                    <div className="hidden sm:block">
                      <span className="text-muted-foreground block text-[10px] font-medium uppercase">
                        From
                      </span>
                      <span className="text-foreground font-mono text-xs font-bold tabular-nums">
                        {product.startingPrice ? formatMoney(product.startingPrice) : "Open"}
                      </span>
                    </div>
                    <span className="bg-secondary text-foreground group-hover:bg-primary group-hover:text-primary-foreground flex size-7 items-center justify-center rounded-full transition-colors">
                      <ArrowUpRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </Link>
              ))
            ) : (
              <div className="text-muted-foreground py-8 text-center text-xs">
                Featured titles will appear here once catalog sync completes.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
