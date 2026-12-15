import { describe, expect, it } from "vitest";
import {
  computeNextStoredTheme,
  getMetaColorSchemeContent,
  parseStoredTheme,
  resolveTheme,
} from "./theme";

describe("theme helpers", () => {
  it("parses valid stored overrides and ignores invalid values", () => {
    expect(parseStoredTheme("light")).toBe("light");
    expect(parseStoredTheme("dark")).toBe("dark");
    expect(parseStoredTheme("system")).toBeNull();
    expect(parseStoredTheme(null)).toBeNull();
  });

  it("resolves system preference when no override is stored", () => {
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("stores literal override on divergence and clears override on revert", () => {
    // System is light: toggling sets dark override, toggling again clears to null
    expect(computeNextStoredTheme(null, false)).toBe("dark");
    expect(computeNextStoredTheme("dark", false)).toBeNull();

    // System is dark: toggling sets light override, toggling again clears to null
    expect(computeNextStoredTheme(null, true)).toBe("light");
    expect(computeNextStoredTheme("light", true)).toBeNull();
  });

  it("maps stored theme to <meta name='color-scheme'> content", () => {
    expect(getMetaColorSchemeContent(null)).toBe("light dark");
    expect(getMetaColorSchemeContent("light")).toBe("light");
    expect(getMetaColorSchemeContent("dark")).toBe("dark");
  });
});
