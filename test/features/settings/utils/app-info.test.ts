import { describe, expect, it } from "vite-plus/test";
import {
  APP_AUTHOR_URL,
  APP_ISSUES_URL,
  APP_PROJECT_LINKS,
  APP_RELEASES_URL,
  APP_REPOSITORY_URL,
  getFallbackAppVersion,
} from "@/features/settings/utils/app-info";

describe("app-info", () => {
  it("exposes valid GitHub author and project links", () => {
    expect(APP_AUTHOR_URL).toBe("https://github.com/Halory-Ito");
    expect(APP_REPOSITORY_URL).toBe("https://github.com/Halory-Ito/Easeify");
    expect(APP_RELEASES_URL).toBe("https://github.com/Halory-Ito/Easeify/releases");
    expect(APP_ISSUES_URL).toBe("https://github.com/Halory-Ito/Easeify/issues");
    expect(APP_PROJECT_LINKS.map((item) => item.url)).toEqual([
      APP_AUTHOR_URL,
      APP_REPOSITORY_URL,
      APP_RELEASES_URL,
      APP_ISSUES_URL,
    ]);
  });

  it("returns a non-empty fallback app version", () => {
    expect(getFallbackAppVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });
});
