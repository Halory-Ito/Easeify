import { useCallback, useEffect, useState } from "react";
import type { ResolvedTheme } from "@/features/settings/hooks/use-theme";
import {
  ACCENT_PRESETS,
  type AccentColorPreference,
  type AccentPresetId,
  DEFAULT_ACCENT_PREFERENCE,
  normalizeHexColor,
  resolveAccentTokens,
} from "@/features/settings/utils/color-theme";

const ACCENT_STORAGE_KEY = "easeify:accent-color";
const ACCENT_EVENT = "easeify:accent-color-change";
const THEME_EVENT = "easeify:theme-change";

const VALID_PRESET_IDS = new Set<string>(ACCENT_PRESETS.map((item) => item.id));

function readStoredAccentPreference(): AccentColorPreference {
  if (typeof window === "undefined") return DEFAULT_ACCENT_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    if (!raw) return DEFAULT_ACCENT_PREFERENCE;
    const parsed = JSON.parse(raw) as Partial<AccentColorPreference>;
    const mode = parsed.mode === "custom" ? "custom" : "preset";
    const presetId: AccentPresetId =
      typeof parsed.presetId === "string" && VALID_PRESET_IDS.has(parsed.presetId)
        ? (parsed.presetId as AccentPresetId)
        : DEFAULT_ACCENT_PREFERENCE.presetId;
    const customHex =
      typeof parsed.customHex === "string" && normalizeHexColor(parsed.customHex)
        ? (normalizeHexColor(parsed.customHex) ?? DEFAULT_ACCENT_PREFERENCE.customHex)
        : DEFAULT_ACCENT_PREFERENCE.customHex;
    return { mode, presetId, customHex };
  } catch {
    return DEFAULT_ACCENT_PREFERENCE;
  }
}

function saveAccentPreference(next: AccentColorPreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted storage errors
  }
}

function getCurrentResolvedTheme(): ResolvedTheme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function applyAccentToDocument(pref: AccentColorPreference): void {
  if (typeof document === "undefined") return;
  const rootStyle = document.documentElement.style;

  // Use app.css defaults cleanly when on default Spotify preset
  if (pref.mode === "preset" && pref.presetId === "spotify") {
    rootStyle.removeProperty("--color-brand");
    rootStyle.removeProperty("--color-brand-border");
    rootStyle.removeProperty("--color-on-brand");
    return;
  }

  const resolvedTheme = getCurrentResolvedTheme();
  const tokens = resolveAccentTokens(pref, resolvedTheme);
  rootStyle.setProperty("--color-brand", tokens.brand);
  rootStyle.setProperty("--color-brand-border", tokens.brandBorder);
  rootStyle.setProperty("--color-on-brand", tokens.onBrand);
}

export function useAccentColorSync(): void {
  useEffect(() => {
    const sync = () => {
      applyAccentToDocument(readStoredAccentPreference());
    };
    sync();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === ACCENT_STORAGE_KEY) {
        sync();
      }
    };

    const observer = new MutationObserver(() => {
      sync();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    window.addEventListener(ACCENT_EVENT, sync);
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      observer.disconnect();
      window.removeEventListener(ACCENT_EVENT, sync);
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

export function useAccentColor() {
  const [preference, setPreference] = useState<AccentColorPreference>(() =>
    readStoredAccentPreference(),
  );

  useEffect(() => {
    const sync = () => {
      const stored = readStoredAccentPreference();
      setPreference(stored);
      applyAccentToDocument(stored);
    };
    sync();
    window.addEventListener(ACCENT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ACCENT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const updatePreference = useCallback((next: AccentColorPreference) => {
    saveAccentPreference(next);
    setPreference(next);
    applyAccentToDocument(next);
    window.dispatchEvent(new Event(ACCENT_EVENT));
  }, []);

  const selectPreset = useCallback(
    (presetId: AccentPresetId) => {
      updatePreference({
        ...readStoredAccentPreference(),
        mode: "preset",
        presetId,
      });
    },
    [updatePreference],
  );

  const selectCustomHex = useCallback(
    (hex: string) => {
      const normalized = normalizeHexColor(hex);
      if (!normalized) return false;
      updatePreference({
        ...readStoredAccentPreference(),
        mode: "custom",
        customHex: normalized,
      });
      return true;
    },
    [updatePreference],
  );

  const resetAccent = useCallback(() => {
    updatePreference(DEFAULT_ACCENT_PREFERENCE);
  }, [updatePreference]);

  return {
    preference,
    selectPreset,
    selectCustomHex,
    resetAccent,
  };
}
