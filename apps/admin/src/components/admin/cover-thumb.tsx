"use client";

import { memo } from "react";
import Image from "next/image";
import { cn } from "@orinth/ui";
import { getBrandThumbTheme } from "@/lib/admin-preview-data";

export interface CoverThumbProps {
  imageUrl: string | null;
  brand: string;
  name: string;
  slug: string;
  sizeClassName?: string;
}

export const CoverThumb = memo(function CoverThumb({
  imageUrl,
  brand,
  name,
  slug,
  sizeClassName = "size-11",
}: CoverThumbProps) {
  const theme = getBrandThumbTheme(brand, slug);

  if (imageUrl) {
    const isInlineDataUrl = imageUrl.startsWith("data:") || imageUrl.startsWith("blob:");

    return (
      <div
        className={cn(
          "border-border bg-muted relative shrink-0 overflow-hidden rounded-lg border",
          sizeClassName,
        )}
      >
        <Image
          src={imageUrl}
          alt={name}
          width={96}
          height={96}
          unoptimized={isInlineDataUrl}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: theme.bgHex }}
      className={cn(
        "border-border/60 flex shrink-0 items-center justify-center rounded-lg border select-none",
        sizeClassName,
      )}
    >
      <span
        style={{ color: theme.accentHex }}
        className="font-mono text-[11px] font-extrabold tracking-tight"
      >
        {theme.monogram}
      </span>
    </div>
  );
});
