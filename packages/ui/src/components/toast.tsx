"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../lib/utils";

export type ToastVariant = "success" | "error" | "info";

export interface ToastOptions {
  title?: string;
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  title?: string;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

export interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  success: (message: string, options?: Omit<ToastOptions, "message" | "variant">) => string;
  error: (message: string, options?: Omit<ToastOptions, "message" | "variant">) => string;
  info: (message: string, options?: Omit<ToastOptions, "message" | "variant">) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 4;

type DocumentWithAriaNotify = Document & {
  ariaNotify?: (announcement: string) => void;
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const remainingMsRef = useRef(item.durationMs);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (paused) {
      return;
    }

    startedAtRef.current = Date.now();
    const timer = window.setTimeout(
      () => {
        onDismiss(item.id);
      },
      Math.max(0, remainingMsRef.current),
    );

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    };
  }, [item.id, onDismiss, paused]);

  const icon =
    item.variant === "success" ? (
      <CheckCircle2 className="text-instant-foreground size-4 shrink-0" aria-hidden="true" />
    ) : item.variant === "error" ? (
      <ShieldAlert className="text-destructive size-4 shrink-0" aria-hidden="true" />
    ) : (
      <Info className="text-primary size-4 shrink-0" aria-hidden="true" />
    );

  const borderTint =
    item.variant === "success"
      ? "border-instant/35"
      : item.variant === "error"
        ? "border-destructive/40"
        : "border-primary/35";

  const iconWrapTint =
    item.variant === "success"
      ? "bg-instant-soft"
      : item.variant === "error"
        ? "bg-destructive/12"
        : "bg-accent";

  const barTint =
    item.variant === "success"
      ? "bg-instant"
      : item.variant === "error"
        ? "bg-destructive"
        : "bg-primary";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 24, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className={cn(
        "bg-popover/95 text-popover-foreground pointer-events-auto relative overflow-hidden rounded-xl border p-3.5 shadow-xl backdrop-blur-md",
        borderTint,
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg",
            iconWrapTint,
          )}
        >
          {icon}
        </span>

        <div className="min-w-0 flex-1 space-y-0.5">
          {item.title && <p className="text-foreground text-xs font-bold">{item.title}</p>}
          <p className="text-foreground/90 text-xs leading-relaxed font-medium break-words">
            {item.message}
          </p>
        </div>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(item.id)}
          className="text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-ring/50 -mt-0.5 -mr-0.5 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[2px]"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Subtle countdown bar */}
      {!paused && (
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: item.durationMs / 1000, ease: "linear" }}
          className={cn(
            "absolute right-0 bottom-0 left-0 h-0.5 origin-left opacity-70 motion-reduce:hidden",
            barTint,
          )}
        />
      )}
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((options: ToastOptions): string => {
    seqRef.current += 1;
    const id = `orinth-toast-${Date.now()}-${seqRef.current}`;
    const variant = options.variant ?? "info";
    const durationMs = options.durationMs ?? (variant === "error" ? 5000 : 3500);

    setToasts((prev) => {
      const next = [
        ...prev,
        { id, title: options.title, message: options.message, variant, durationMs },
      ];
      return next.slice(-MAX_TOASTS);
    });

    const announcement = options.title ? `${options.title}: ${options.message}` : options.message;
    setLiveAnnouncement(announcement);
    if (typeof document !== "undefined") {
      (document as DocumentWithAriaNotify).ariaNotify?.(announcement);
    }

    return id;
  }, []);

  const success = useCallback(
    (message: string, options?: Omit<ToastOptions, "message" | "variant">) =>
      toast({ ...options, message, variant: "success" }),
    [toast],
  );

  const error = useCallback(
    (message: string, options?: Omit<ToastOptions, "message" | "variant">) =>
      toast({ ...options, message, variant: "error" }),
    [toast],
  );

  const info = useCallback(
    (message: string, options?: Omit<ToastOptions, "message" | "variant">) =>
      toast({ ...options, message, variant: "info" }),
    [toast],
  );

  const latestToastId = toasts.at(-1)?.id;

  // Re-promote popover="manual" on each new toast so it always sits above open modal <dialog>s
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || toasts.length === 0) return;

    if (typeof el.showPopover === "function") {
      try {
        if (el.matches(":popover-open")) {
          el.hidePopover();
        }
        el.showPopover();
      } catch {
        // Ignore if top-layer promotion is unavailable in this environment
      }
    }
  }, [latestToastId, toasts.length]);

  const handleAllExited = useCallback(() => {
    const el = viewportRef.current;
    if (!el || toasts.length > 0) return;
    if (typeof el.hidePopover === "function") {
      try {
        if (el.matches(":popover-open")) {
          el.hidePopover();
        }
      } catch {
        // Ignore cleanup failure
      }
    }
  }, [toasts.length]);

  const value = useMemo<ToastContextValue>(
    () => ({ toast, success, error, info, dismiss }),
    [dismiss, error, info, success, toast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Pre-mounted polite live region for assistive technology fallback */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top-layer toast stack */}
      <div
        ref={viewportRef}
        popover="manual"
        role="region"
        aria-label="Notifications"
        className="orinth-toast-viewport z-[100]"
      >
        <div className="flex flex-col gap-2.5">
          <AnimatePresence initial={false} onExitComplete={handleAllExited}>
            {toasts.map((item) => (
              <ToastCard key={item.id} item={item} onDismiss={dismiss} />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}
