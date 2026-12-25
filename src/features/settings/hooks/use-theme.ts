import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

export type ThemePreference = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

const THEME_STORAGE_KEY = "easeify:theme";
const THEME_EVENT = "easeify:theme-change";

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "dark";
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === "dark" || raw === "light" || raw === "system") {
      return raw;
    }
  } catch {
    // Ignore storage access failures in restricted environments
  }
  return "dark";
}

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === "dark" || preference === "light") {
    return preference;
  }
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeToDocument(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.classList.toggle("dark", resolved === "dark");
  }
  return resolved;
}

function runThemeCrossFade(
  preference: ThemePreference,
  afterDomUpdate?: () => void,
): ResolvedTheme {
  const nextResolved = resolveTheme(preference);
  if (typeof window === "undefined" || typeof document === "undefined") {
    afterDomUpdate?.();
    return nextResolved;
  }

  const currentResolved = document.documentElement.dataset.theme;
  if (currentResolved === nextResolved) {
    applyThemeToDocument(preference);
    afterDomUpdate?.();
    return nextResolved;
  }

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReducedMotion) {
    applyThemeToDocument(preference);
    afterDomUpdate?.();
    return nextResolved;
  }

  if (typeof document.startViewTransition === "function") {
    document.startViewTransition(() => {
      applyThemeToDocument(preference);
      if (afterDomUpdate) {
        flushSync(afterDomUpdate);
      }
    });
    return nextResolved;
  }

  // Fallback for browsers without View Transitions API
  document.documentElement.classList.add("theme-transitioning");
  applyThemeToDocument(preference);
  afterDomUpdate?.();
  window.setTimeout(() => {
    document.documentElement.classList.remove("theme-transitioning");
  }, 340);

  return nextResolved;
}

export function useThemeSync(): void {
  useEffect(() => {
    applyThemeToDocument(readStoredPreference());

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (readStoredPreference() === "system") {
        runThemeCrossFade("system", () => {
          window.dispatchEvent(new Event(THEME_EVENT));
        });
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        runThemeCrossFade(readStoredPreference(), () => {
          window.dispatchEvent(new Event(THEME_EVENT));
        });
      }
    };

    mediaQuery.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      mediaQuery.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

export function useTheme(): {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemePreference) => void;
} {
  const [preference, setPreference] = useState<ThemePreference>(() => readStoredPreference());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveTheme(readStoredPreference()),
  );

  useEffect(() => {
    const syncState = () => {
      const current = readStoredPreference();
      setPreference(current);
      setResolvedTheme(resolveTheme(current));
    };

    syncState();
    window.addEventListener(THEME_EVENT, syncState);
    return () => {
      window.removeEventListener(THEME_EVENT, syncState);
    };
  }, []);

  const setTheme = useCallback((next: ThemePreference) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }

    const nextResolved = resolveTheme(next);
    runThemeCrossFade(next, () => {
      setPreference(next);
      setResolvedTheme(nextResolved);
      window.dispatchEvent(new Event(THEME_EVENT));
    });
  }, []);

  return { preference, resolvedTheme, setTheme };
}
