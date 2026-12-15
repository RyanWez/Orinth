"use client";

import { motion } from "motion/react";
import { cn } from "@orinth/ui";
import type { CatalogSource } from "@/lib/catalog-api";

export type CatalogFilterKey = "ALL" | "GAME_TOPUP" | "FEATURED" | "SUBSCRIPTION";

const FILTER_OPTIONS: readonly { key: CatalogFilterKey; label: string }[] = [
  { key: "ALL", label: "All Titles" },
  { key: "GAME_TOPUP", label: "Game Top-Ups" },
  { key: "FEATURED", label: "Featured" },
  { key: "SUBSCRIPTION", label: "Subscriptions" },
];

export interface FilterBarProps {
  activeFilter: CatalogFilterKey;
  onFilterChange: (key: CatalogFilterKey) => void;
  totalCount: number;
  source: CatalogSource | null;
}

export function FilterBar({ activeFilter, onFilterChange, totalCount, source }: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div
        role="tablist"
        aria-label="Filter catalog titles"
        className="border-border bg-card inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border p-1 shadow-xs sm:rounded-full"
      >
        {FILTER_OPTIONS.map((option) => {
          const isActive = activeFilter === option.key;
          return (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onFilterChange(option.key)}
              className={cn(
                "relative cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 sm:px-3.5",
                isActive
                  ? "text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="catalog-filter-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="bg-primary absolute inset-0 rounded-full shadow-xs"
                />
              )}
              <span className="relative z-10">{option.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2.5 text-xs">
        {source === "preview" && (
          <span className="border-border bg-secondary text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium">
            <span className="bg-coral size-1.5 rounded-full" aria-hidden="true" />
            Preview Catalog
          </span>
        )}
        <span className="text-muted-foreground font-mono font-medium tabular-nums">
          {totalCount} {totalCount === 1 ? "title" : "titles"}
        </span>
      </div>
    </div>
  );
}
