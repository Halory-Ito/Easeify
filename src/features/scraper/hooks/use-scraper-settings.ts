import { useCallback, useEffect, useState } from "react";
import type { ScraperProviderId } from "@/lib/scraper/types";

export interface ScraperSettings {
  provider: ScraperProviderId;
  neteaseCookie: string;
  neteaseCookieEnabled: boolean;
  autoScrape: boolean;
  reportListening: boolean;
}

const SCRAPER_STORAGE_KEY = "easeify:scraper-settings";
const SCRAPER_EVENT = "easeify:scraper-settings-change";

const DEFAULT_SETTINGS: ScraperSettings = {
  provider: "netease",
  neteaseCookie: "",
  neteaseCookieEnabled: true,
  autoScrape: false,
  reportListening: false,
};

export function getActiveNeteaseCookie(
  settings: Pick<ScraperSettings, "neteaseCookie" | "neteaseCookieEnabled">,
): string {
  return settings.neteaseCookieEnabled ? settings.neteaseCookie.trim() : "";
}

export function readScraperSettings(): ScraperSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SCRAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScraperSettings>;
    return {
      provider: parsed.provider === "netease" ? parsed.provider : "netease",
      neteaseCookie: typeof parsed.neteaseCookie === "string" ? parsed.neteaseCookie : "",
      neteaseCookieEnabled:
        typeof parsed.neteaseCookieEnabled === "boolean" ? parsed.neteaseCookieEnabled : true,
      reportListening: parsed.reportListening === true,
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
  setNeteaseCookieEnabled: (enabled: boolean) => void;
  setReportListening: (enabled: boolean) => void;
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
      const trimmed = neteaseCookie.trim();
      update({
        neteaseCookie: trimmed,
        neteaseCookieEnabled: Boolean(trimmed),
        reportListening: false,
      });
    },
    [update],
  );

  const setNeteaseCookieEnabled = useCallback(
    (neteaseCookieEnabled: boolean) => {
      update({
        neteaseCookieEnabled,
        ...(neteaseCookieEnabled ? {} : { reportListening: false }),
      });
    },
    [update],
  );

  const setAutoScrape = useCallback(
    (autoScrape: boolean) => {
      update({ autoScrape });
    },
    [update],
  );

  return {
    settings,
    setProvider,
    setNeteaseCookie,
    setNeteaseCookieEnabled,
    setAutoScrape,
    setReportListening: (reportListening: boolean) => update({ reportListening }),
  };
}
