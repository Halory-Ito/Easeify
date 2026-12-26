import { createRequire } from "node:module";
import {
  createNeteaseScraperAdapter,
  type NeteaseScraperApiModule,
} from "@/lib/netease-core/scraper-adapter";

let cachedApiModule: NeteaseScraperApiModule | null = null;

function getNeteaseApi(): NeteaseScraperApiModule {
  if (!cachedApiModule) {
    const require = createRequire(import.meta.url);
    cachedApiModule = require("@neteasecloudmusicapienhanced/api") as NeteaseScraperApiModule;
  }
  return cachedApiModule;
}

/**
 * NetEase Cloud Music scraper adapter backed by `@neteasecloudmusicapienhanced/api`.
 */
export const neteaseScraperAdapter = createNeteaseScraperAdapter(getNeteaseApi);
