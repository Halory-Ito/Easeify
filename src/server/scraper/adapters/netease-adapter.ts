import {
  createNeteaseScraperAdapter,
  type NeteaseScraperApiModule,
} from "@/lib/netease-core/scraper-adapter";
import { getLazyNeteaseApi } from "@/server/netease-api-loader";

function getNeteaseApi(): NeteaseScraperApiModule {
  return getLazyNeteaseApi();
}

/**
 * NetEase Cloud Music scraper adapter backed by `@neteasecloudmusicapienhanced/api`.
 */
export const neteaseScraperAdapter = createNeteaseScraperAdapter(getNeteaseApi);
