import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  getActiveNeteaseCookie,
  readScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";

function mockWindowStorage(initial?: Record<string, string>) {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => {
          data.set(key, value);
        },
        removeItem: (key: string) => {
          data.delete(key);
        },
      },
    },
  });
}

describe("use-scraper-settings cookie toggle", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  it("returns the trimmed cookie only when enabled", () => {
    expect(
      getActiveNeteaseCookie({ neteaseCookie: "  MUSIC_U=abc  ", neteaseCookieEnabled: true }),
    ).toBe("MUSIC_U=abc");
    expect(
      getActiveNeteaseCookie({ neteaseCookie: "MUSIC_U=abc", neteaseCookieEnabled: false }),
    ).toBe("");
    expect(getActiveNeteaseCookie({ neteaseCookie: "   ", neteaseCookieEnabled: true })).toBe("");
  });

  it("defaults neteaseCookieEnabled to true for existing saved settings without the flag", () => {
    mockWindowStorage({
      "easeify:scraper-settings": JSON.stringify({
        provider: "netease",
        neteaseCookie: "MUSIC_U=legacy",
        autoScrape: true,
      }),
    });

    const settings = readScraperSettings();
    expect(settings.neteaseCookie).toBe("MUSIC_U=legacy");
    expect(settings.neteaseCookieEnabled).toBe(true);
    expect(getActiveNeteaseCookie(settings)).toBe("MUSIC_U=legacy");
  });

  it("preserves stored cookie while returning empty active cookie when disabled", () => {
    mockWindowStorage({
      "easeify:scraper-settings": JSON.stringify({
        provider: "netease",
        neteaseCookie: "MUSIC_U=saved",
        neteaseCookieEnabled: false,
      }),
    });

    const settings = readScraperSettings();
    expect(settings.neteaseCookie).toBe("MUSIC_U=saved");
    expect(settings.neteaseCookieEnabled).toBe(false);
    expect(getActiveNeteaseCookie(settings)).toBe("");
  });
});
