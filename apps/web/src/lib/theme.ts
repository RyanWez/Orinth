export const THEME_STORAGE_KEY = "orinth-color-scheme";
export const THEME_CHANGE_EVENT = "orinth-theme-change";

export type StoredTheme = "light" | "dark" | null;
export type ResolvedTheme = "light" | "dark";

export function parseStoredTheme(raw: string | null): StoredTheme {
  if (raw === "light" || raw === "dark") {
    return raw;
  }
  return null;
}

export function resolveTheme(stored: StoredTheme, systemPrefersDark: boolean): ResolvedTheme {
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return systemPrefersDark ? "dark" : "light";
}

/**
 * Two-state smart toggle:
 * - Toggles away from currently rendered scheme.
 * - Stores literal value when differing from system preference.
 * - Clears stored override (reverts to system) when toggling back to match system.
 */
export function computeNextStoredTheme(
  currentStored: StoredTheme,
  systemPrefersDark: boolean,
): StoredTheme {
  const currentRendered = resolveTheme(currentStored, systemPrefersDark);
  const target: ResolvedTheme = currentRendered === "dark" ? "light" : "dark";
  const systemTheme: ResolvedTheme = systemPrefersDark ? "dark" : "light";

  return target === systemTheme ? null : target;
}

export function getMetaColorSchemeContent(stored: StoredTheme): "light dark" | "light" | "dark" {
  return stored ?? "light dark";
}

export const ANTI_FOUC_THEME_SCRIPT = `(function(){try{var k="${THEME_STORAGE_KEY}";var s=localStorage.getItem(k);var d=window.matchMedia("(prefers-color-scheme: dark)").matches;var v=s==="light"||s==="dark"?s:(d?"dark":"light");var m=document.querySelector('meta[name="color-scheme"]');if(m){m.setAttribute("content",s==="light"||s==="dark"?s:"light dark");}document.documentElement.classList.toggle("dark",v==="dark");}catch(e){}})();`;
