"use client";

import { Check } from "lucide-react";
import { motion } from "motion/react";
import type { PublicOfferDto } from "@orinth/types";
import { formatMoney } from "@/lib/money";

export interface OfferChoiceCardProps {
  offer: PublicOfferDto;
  selected: boolean;
  onSelect: (offerId: string) => void;
  popular?: boolean;
}

export function OfferChoiceCard({
  offer,
  selected,
  onSelect,
  popular = false,
}: OfferChoiceCardProps) {
  return (
    <motion.label
      whileTap={{ scale: 0.985 }}
      className="orinth-choice-card bg-card hover:bg-surface-elevated/40 relative flex cursor-pointer flex-col justify-between gap-2 rounded-xl p-3 select-none sm:gap-3 sm:rounded-2xl sm:p-4"
    >
      <input
        type="radio"
        name="orinth-package"
        value={offer.id}
        checked={selected}
        onChange={() => onSelect(offer.id)}
        className="sr-only"
      />

      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          {popular && (
            <span className="bg-coral-soft text-coral-foreground inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase sm:px-2 sm:text-[10px]">
              Best Value
            </span>
          )}
          <p className="text-card-foreground line-clamp-2 text-xs leading-snug font-bold sm:text-sm">
            {offer.name}
          </p>
        </div>

        <span
          aria-hidden="true"
          className={
            selected
              ? "bg-primary text-primary-foreground flex size-4.5 shrink-0 items-center justify-center rounded-full transition-colors sm:size-5"
              : "border-input flex size-4.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors sm:size-5"
          }
        >
          {selected && <Check className="size-2.5 stroke-[3] sm:size-3" />}
        </span>
      </div>

      <div className="border-border/60 flex flex-wrap items-baseline justify-between gap-1 border-t pt-2 sm:pt-2.5">
        <span className="text-foreground font-mono text-sm font-extrabold tabular-nums sm:text-base">
          {formatMoney(offer.price)}
        </span>
        {offer.stock !== null && (
          <span className="text-muted-foreground font-mono text-[10px] sm:text-[11px]">
            {offer.stock} left
          </span>
        )}
      </div>
    </motion.label>
  );
}
