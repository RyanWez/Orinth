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
      className="orinth-choice-card bg-card hover:bg-surface-elevated/40 relative flex cursor-pointer flex-col justify-between gap-3 rounded-2xl p-4 select-none"
    >
      <input
        type="radio"
        name="orinth-package"
        value={offer.id}
        checked={selected}
        onChange={() => onSelect(offer.id)}
        className="sr-only"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          {popular && (
            <span className="bg-coral-soft text-coral-foreground inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase">
              Best Value
            </span>
          )}
          <p className="text-card-foreground text-sm leading-snug font-bold">{offer.name}</p>
        </div>

        <span
          aria-hidden="true"
          className={
            selected
              ? "bg-primary text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full transition-colors"
              : "border-input flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
          }
        >
          {selected && <Check className="size-3 stroke-[3]" />}
        </span>
      </div>

      <div className="border-border/60 flex items-baseline justify-between gap-2 border-t pt-2.5">
        <span className="text-foreground font-mono text-base font-extrabold tabular-nums">
          {formatMoney(offer.price)}
        </span>
        {offer.stock !== null && (
          <span className="text-muted-foreground font-mono text-[11px]">{offer.stock} left</span>
        )}
      </div>
    </motion.label>
  );
}
