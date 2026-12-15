"use client";

import Link from "next/link";
import { ArrowRight, Flame, Zap } from "lucide-react";
import type { PublicProductSummaryDto } from "@orinth/types";
import { formatMoney } from "@/lib/money";
import { BrandArtwork } from "./brand-artwork";

export interface GameCardProps {
  product: PublicProductSummaryDto;
  priority?: boolean;
}

export function GameCard({ product, priority = false }: GameCardProps) {
  return (
    <Link
      href={`/games/${product.slug}`}
      className="group block h-full rounded-2xl focus-visible:outline-none"
    >
      <article className="orinth-card-hover border-border bg-card group-focus-visible:ring-ring/50 hover:border-primary/45 @container flex h-full flex-col overflow-hidden rounded-2xl border p-2.5 shadow-xs group-focus-visible:ring-[3px] hover:shadow-md">
        {/* Inset Collector Artwork Frame */}
        <div className="border-border/70 relative aspect-[4/3] w-full overflow-hidden rounded-xl border">
          <BrandArtwork
            imageUrl={product.imageUrl}
            brand={product.brand}
            name={product.name}
            slug={product.slug}
            productType={product.productType}
            priority={priority}
          />

          {/* Top-row status badges (clear of centered emblem) */}
          <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-2">
            {product.deliveryMode === "INSTANT" ? (
              <span className="border-border/80 bg-card/92 text-instant-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold backdrop-blur-sm">
                <Zap className="text-instant size-3 fill-current" aria-hidden="true" />
                Instant
              </span>
            ) : (
              <span />
            )}

            <span className="border-border/80 bg-card/92 text-foreground rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase backdrop-blur-sm">
              {product.region}
            </span>
          </div>
        </div>

        {/* Dedicated Solid Info Footer */}
        <div className="flex flex-1 flex-col justify-between gap-3 px-1.5 pt-3 pb-1">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground truncate text-[11px] font-bold tracking-wider uppercase">
                {product.brand}
              </p>
              {product.isFeatured && (
                <span className="bg-coral-soft text-coral-foreground inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold">
                  <Flame className="size-2.5 fill-current" aria-hidden="true" />
                  Hot
                </span>
              )}
            </div>
            <h3 className="text-card-foreground mt-0.5 line-clamp-1 text-sm font-bold tracking-tight @min-[220px]:text-base">
              {product.name}
            </h3>
          </div>

          <div className="border-border/60 flex items-center justify-between gap-2 border-t pt-2.5">
            <div className="min-w-0">
              <span className="text-muted-foreground block text-[10px] font-medium uppercase">
                Starting from
              </span>
              <span className="text-foreground font-mono text-sm font-extrabold tabular-nums">
                {product.startingPrice ? formatMoney(product.startingPrice) : "View packs"}
              </span>
            </div>

            <span className="bg-secondary text-foreground group-hover:bg-primary group-hover:text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full transition-colors">
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}
