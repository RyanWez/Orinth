import { cn } from "../lib/utils";

export interface OrinthLogoProps {
  /** Visual size preset for the logo mark. */
  size?: "sm" | "md" | "lg";
  /** Accessible alt text (leave empty when paired with visible "Orinth" wordmark). */
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<OrinthLogoProps["size"]>, string> = {
  sm: "size-8",
  md: "size-9",
  lg: "size-11",
};

/**
 * Theme-adaptive Orinth brand mark using pre-tinted light/dark PNG variants
 * so the logo stays sharp against both Daylight Crisp and Twilight Slate surfaces.
 */
export function OrinthLogo({ size = "md", alt = "", className }: OrinthLogoProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        SIZE_CLASSES[size],
        className,
      )}
    >
      <img
        src="/brand/orinth-logo-light.png"
        alt={alt}
        width={44}
        height={44}
        decoding="async"
        className="size-full object-contain dark:hidden"
      />
      <img
        src="/brand/orinth-logo-dark.png"
        alt={alt}
        width={44}
        height={44}
        decoding="async"
        className="hidden size-full object-contain dark:block"
      />
    </span>
  );
}
