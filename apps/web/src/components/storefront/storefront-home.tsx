"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SearchX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@orinth/ui";
import { fetchPublicProducts } from "@/lib/catalog-api";
import { useStorefrontCurrency } from "@/providers/currency-provider";
import { FilterBar, type CatalogFilterKey } from "./filter-bar";
import { GameCard } from "./game-card";
import { GameGridSkeleton } from "./game-grid-skeleton";
import { HeroSpotlight } from "./hero-spotlight";
import { Navbar } from "./navbar";

export function StorefrontHome() {
  const { currency } = useStorefrontCurrency();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<CatalogFilterKey>("ALL");

  const trimmedSearch = searchQuery.trim();

  const featuredQuery = useQuery({
    queryKey: ["public-catalog-featured", currency],
    queryFn: () =>
      fetchPublicProducts({
        page: 1,
        pageSize: 3,
        featured: true,
        currency,
      }),
    placeholderData: keepPreviousData,
  });

  const catalogQuery = useQuery({
    queryKey: ["public-catalog", currency, trimmedSearch, activeFilter],
    queryFn: () =>
      fetchPublicProducts({
        page: 1,
        pageSize: 24,
        q: trimmedSearch || undefined,
        productType:
          activeFilter === "GAME_TOPUP" || activeFilter === "SUBSCRIPTION"
            ? activeFilter
            : undefined,
        featured: activeFilter === "FEATURED" ? true : undefined,
        currency,
      }),
    placeholderData: keepPreviousData,
  });

  const products = catalogQuery.data?.data.items ?? [];
  const totalCount = catalogQuery.data?.data.total ?? 0;
  const source = catalogQuery.data?.source ?? null;
  const featuredProducts = featuredQuery.data?.data.items ?? [];

  const handleReset = () => {
    setSearchQuery("");
    setActiveFilter("ALL");
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <Navbar />

      <main className="flex-1 pb-16">
        <HeroSpotlight
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          featuredProducts={featuredProducts}
        />

        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <FilterBar
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            totalCount={totalCount}
            source={source}
          />

          {catalogQuery.isPending ? (
            <GameGridSkeleton count={8} />
          ) : products.length === 0 ? (
            <div className="border-border bg-card flex flex-col items-center justify-center gap-3 rounded-2xl border px-6 py-16 text-center">
              <span className="bg-secondary text-muted-foreground flex size-12 items-center justify-center rounded-2xl">
                <SearchX className="size-6" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h2 className="text-foreground text-base font-bold">No matching titles found</h2>
                <p className="text-muted-foreground text-sm">
                  Try clearing your search or switching back to all catalog titles.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={handleReset} className="mt-1">
                Reset filters
              </Button>
            </div>
          ) : (
            <motion.div
              layout="position"
              className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
            >
              <AnimatePresence mode="popLayout">
                {products.map((product, index) => (
                  <motion.div
                    key={product.id}
                    layout="position"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{
                      duration: 0.22,
                      delay: Math.min(index * 0.03, 0.22),
                      ease: "easeOut",
                    }}
                  >
                    <GameCard product={product} priority={index < 4} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </section>
      </main>

      <footer className="border-border bg-card border-t py-6">
        <div className="text-muted-foreground mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs sm:flex-row sm:px-6">
          <p className="font-medium">
            Orinth Digital Storefront · Automated Game Top-Ups &amp; Subscriptions
          </p>
          <p className="font-mono text-[11px]">Transparent Minor-Unit Pricing · MMK / USD</p>
        </div>
      </footer>
    </div>
  );
}
