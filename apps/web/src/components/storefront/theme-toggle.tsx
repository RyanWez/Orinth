"use client";

import { Moon, Sun } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "@/providers/theme-provider";

export function ThemeToggle() {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <motion.button
      type="button"
      onClick={toggleTheme}
      whileTap={{ scale: 0.94 }}
      aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="border-border bg-secondary hover:bg-surface-elevated text-foreground focus-visible:ring-ring/50 inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors outline-none focus-visible:ring-[3px]"
    >
      {/* CSS-driven icon branches prevent SSR/hydration flicker before JS runs */}
      <span className="inline-flex items-center gap-1.5 dark:hidden">
        <Moon className="text-primary size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Dark</span>
      </span>
      <span className="hidden items-center gap-1.5 dark:inline-flex">
        <Sun className="text-coral size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Light</span>
      </span>
    </motion.button>
  );
}
