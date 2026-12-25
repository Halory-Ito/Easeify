import { useCallback, useEffect, useState } from "react";
import type { ScraperProviderId } from "@/lib/scraper/types";

export interface ScraperSettings {
  provider: ScraperProviderId;
  neteaseCookie: string;
  autoScrape: boolean;
}

const SCRAPER_STORAGE_KEY = "easeify:scraper-settings";
const SCRAPER_EVENT = "easeify:scraper-settings-change";

const DEFAULT_SETTINGS: ScraperSettings = {
  provider: "netease",
  neteaseCookie: "",
  autoScrape: false,
};

export function readScraperSettings(): ScraperSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SCRAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScraperSettings>;
    return {
      provider: parsed.provider === "netease" ? parsed.provider : "netease",
      neteaseCookie: typeof parsed.neteaseCookie === "string" ? parsed.neteaseCookie : "",
      autoScrape: typeof parsed.autoScrape === "boolean" ? parsed.autoScrape : false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveScraperSettings(next: ScraperSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SCRAPER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted storage errors
  }
}

export function useScraperSettings(): {
  settings: ScraperSettings;
  setProvider: (provider: ScraperProviderId) => void;
  setNeteaseCookie: (cookie: string) => void;
  setAutoScrape: (enabled: boolean) => void;
} {
  const [settings, setSettings] = useState<ScraperSettings>(() => readScraperSettings());

  useEffect(() => {
    const sync = () => setSettings(readScraperSettings());
    sync();
    window.addEventListener(SCRAPER_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SCRAPER_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((patch: Partial<ScraperSettings>) => {
    const next: ScraperSettings = {
      ...readScraperSettings(),
      ...patch,
    };
    saveScraperSettings(next);
    setSettings(next);
    window.dispatchEvent(new Event(SCRAPER_EVENT));
  }, []);

  const setProvider = useCallback(
    (provider: ScraperProviderId) => {
      update({ provider });
    },
    [update],
  );

  const setNeteaseCookie = useCallback(
    (neteaseCookie: string) => {
      update({ neteaseCookie: neteaseCookie.trim() });
    },
    [update],
  );

  const setAutoScrape = useCallback(
    (autoScrape: boolean) => {
      update({ autoScrape });
    },
    [update],
  );

  return { settings, setProvider, setNeteaseCookie, setAutoScrape };
}
