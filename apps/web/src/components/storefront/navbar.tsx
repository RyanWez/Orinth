"use client";

import Link from "next/link";
import { Zap } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@orinth/ui";
import type { CurrencyCode } from "@orinth/types";
import { useStorefrontCurrency } from "@/providers/currency-provider";
import { ThemeToggle } from "./theme-toggle";

const DISPLAY_CURRENCIES: readonly CurrencyCode[] = ["MMK", "USD"];

export function Navbar() {
  const { currency, setCurrency } = useStorefrontCurrency();

  return (
    <header className="border-border bg-background/92 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="focus-visible:ring-ring/50 flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-[3px]"
        >
          <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-xl shadow-xs">
            <Zap className="size-4.5 fill-current" aria-hidden="true" />
          </span>
          <span className="flex items-baseline gap-2">
            <span className="text-foreground text-lg font-extrabold tracking-tight">Orinth</span>
            <span className="bg-secondary text-muted-foreground hidden rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase sm:inline">
              Top-Up
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          <div
            role="group"
            aria-label="Storefront currency"
            className="border-border bg-secondary inline-flex h-9 items-center rounded-full border p-0.5"
          >
            {DISPLAY_CURRENCIES.map((code) => {
              const isActive = currency === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  aria-pressed={isActive}
                  className={cn(
                    "relative cursor-pointer rounded-full px-3 py-1 font-mono text-xs font-bold transition-colors outline-none focus-visible:ring-2",
                    isActive
                      ? "text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-currency-pill"
                      transition={{ type: "spring", stiffness: 440, damping: 32 }}
                      className="bg-primary absolute inset-0 rounded-full shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{code}</span>
                </button>
              );
            })}
          </div>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
