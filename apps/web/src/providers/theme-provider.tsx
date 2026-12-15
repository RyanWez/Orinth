"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  computeNextStoredTheme,
  getMetaColorSchemeContent,
  parseStoredTheme,
  resolveTheme,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type StoredTheme,
} from "@/lib/theme";

interface ThemeContextValue {
  storedTheme: StoredTheme;
  resolvedTheme: ResolvedTheme;
  isSystemDefault: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const MEDIA_QUERY = "(prefers-color-scheme: dark)";

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MEDIA_QUERY).matches;
}

function readStoredThemeSafe(): StoredTheme {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

function applyThemeToDom(stored: StoredTheme, systemPrefersDark: boolean): void {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(stored, systemPrefersDark);
  const metaContent = getMetaColorSchemeContent(stored);

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", metaContent);
  }
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const mql = window.matchMedia(MEDIA_QUERY);
  const handleChange = () => {
    applyThemeToDom(readStoredThemeSafe(), mql.matches);
    onStoreChange();
  };

  window.addEventListener(THEME_CHANGE_EVENT, handleChange);
  window.addEventListener("storage", handleChange);
  mql.addEventListener("change", handleChange);

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, handleChange);
    window.removeEventListener("storage", handleChange);
    mql.removeEventListener("change", handleChange);
  };
}

function getThemeSnapshot(): string {
  const stored = readStoredThemeSafe();
  const sysDark = getSystemPrefersDark();
  return `${stored ?? "auto"}:${sysDark ? "dark" : "light"}`;
}

function getServerThemeSnapshot(): string {
  return "auto:light";
}

function parseSnapshot(snapshot: string): {
  storedTheme: StoredTheme;
  resolvedTheme: ResolvedTheme;
} {
  const [storedPart = "auto", sysPart = "light"] = snapshot.split(":");
  const storedTheme: StoredTheme =
    storedPart === "light" || storedPart === "dark" ? storedPart : null;
  const resolvedTheme = resolveTheme(storedTheme, sysPart === "dark");
  return { storedTheme, resolvedTheme };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
  const { storedTheme, resolvedTheme } = parseSnapshot(snapshot);

  useEffect(() => {
    applyThemeToDom(readStoredThemeSafe(), getSystemPrefersDark());
  }, []);

  const toggleTheme = useCallback(() => {
    const sysDark = getSystemPrefersDark();
    const currentStored = readStoredThemeSafe();
    const nextStored = computeNextStoredTheme(currentStored, sysDark);

    const commit = () => {
      try {
        if (nextStored === null) {
          window.localStorage.removeItem(THEME_STORAGE_KEY);
        } else {
          window.localStorage.setItem(THEME_STORAGE_KEY, nextStored);
        }
      } catch {
        // Ignore storage errors in restricted browsing contexts
      }

      applyThemeToDom(nextStored, sysDark);
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };

    if (!reducedMotion && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(commit);
    } else {
      commit();
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        storedTheme,
        resolvedTheme,
        isSystemDefault: storedTheme === null,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
