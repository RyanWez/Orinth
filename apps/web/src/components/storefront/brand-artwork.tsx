"use client";

import Image from "next/image";
import { Gamepad2, Sparkles } from "lucide-react";
import { cn } from "@orinth/ui";
import { getBrandArtworkTheme } from "@/lib/catalog-preview-data";

export interface BrandArtworkProps {
  imageUrl: string | null;
  brand: string;
  name: string;
  slug: string;
  productType?: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  compact?: boolean;
}

export function BrandArtwork({
  imageUrl,
  brand,
  name,
  slug,
  productType = "GAME_TOPUP",
  className,
  sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
  priority = false,
  compact = false,
}: BrandArtworkProps) {
  const theme = getBrandArtworkTheme(brand, slug);

  if (imageUrl) {
    return (
      <div className={cn("bg-muted relative h-full w-full overflow-hidden", className)}>
        <Image
          src={imageUrl}
          alt={name}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>
    );
  }

  const Icon = productType === "SUBSCRIPTION" ? Sparkles : Gamepad2;

  return (
    <div
      style={{ backgroundColor: theme.bgHex }}
      className={cn(
        "relative flex h-full w-full flex-col items-center justify-center overflow-hidden text-center select-none",
        compact ? "p-2" : "px-4 pt-9 pb-5",
        className,
      )}
    >
      {/* Subtle architectural dot matrix (no color gradients) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]"
      >
        <defs>
          <pattern id={`dots-${slug}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="#ffffff" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#dots-${slug})`} />
      </svg>

      {/* Crisp geometric corner bracket */}
      {!compact && (
        <div
          aria-hidden="true"
          style={{ borderColor: theme.accentHex }}
          className="pointer-events-none absolute right-3 bottom-3 size-8 rounded-br-lg border-r-2 border-b-2 opacity-35"
        />
      )}

      {compact ? (
        <span
          style={{ color: theme.accentHex }}
          className="relative z-10 font-mono text-xs font-extrabold tracking-tight"
        >
          {theme.monogram}
        </span>
      ) : (
        <div className="relative z-10 flex flex-col items-center gap-1.5 transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100">
          <span
            style={{
              backgroundColor: "rgba(255,255,255,0.12)",
              color: theme.accentHex,
            }}
            className="inline-flex size-9 items-center justify-center rounded-xl"
          >
            <Icon className="size-4.5" />
          </span>

          <div className="space-y-0.5">
            <p className="font-mono text-2xl leading-none font-extrabold tracking-tight text-white">
              {theme.monogram}
            </p>
            <p
              style={{ color: theme.accentHex }}
              className="text-[10px] font-bold tracking-widest uppercase"
            >
              {theme.label}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
