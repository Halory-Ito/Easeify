import { describe, expect, it } from "vite-plus/test";
import {
  getOrderedScraperAdapters,
  getScraperAdapter,
  listScraperProviders,
} from "@/server/scraper/registry";

describe("scraper adapter registry", () => {
  it("registers the netease adapter by default", () => {
    const providers = listScraperProviders();
    expect(providers.some((p) => p.id === "netease")).toBe(true);

    const adapter = getScraperAdapter("netease");
    expect(adapter.id).toBe("netease");
    expect(typeof adapter.searchTracks).toBe("function");
    expect(typeof adapter.getTrackLyrics).toBe("function");
    expect(typeof adapter.scrapeArtist).toBe("function");
    expect(typeof adapter.scrapeAlbum).toBe("function");
  });

  it("orders adapters with preferred provider first", () => {
    const ordered = getOrderedScraperAdapters("netease");
    expect(ordered[0]?.id).toBe("netease");
  });
});
