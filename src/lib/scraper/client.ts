import type {
  AlbumScrapeQuery,
  ArtistScrapeQuery,
  ScrapedAlbumProfile,
  ScrapedArtistProfile,
  ScrapedTrackMatch,
  ScrapedTrackMetadata,
  ScraperProviderMeta,
  ScraperRequestOptions,
  TrackScrapeQuery,
} from "@/lib/scraper/types";
import {
  fetchScraperImageFn,
  listScraperProvidersFn,
  type ScrapedImagePayload,
  scrapeAlbumProfileFn,
  scrapeArtistProfileFn,
  scrapeTrackMetadataFn,
  searchScrapedTracksFn,
} from "@/server/scraper/server-fns";

export const AVAILABLE_SCRAPER_PROVIDERS: ScraperProviderMeta[] = [
  {
    id: "netease",
    name: "网易云音乐",
    description: "通过网易云音乐资料库刮削曲目、歌词、艺术家与专辑信息",
  },
];

export interface ScraperTransport {
  listProviders(): Promise<ScraperProviderMeta[]>;
  searchTracks(
    query: TrackScrapeQuery,
    options?: ScraperRequestOptions,
  ): Promise<ScrapedTrackMatch[]>;
  scrapeTrackMetadata(
    query: TrackScrapeQuery & { providerTrackId?: string },
    options?: ScraperRequestOptions,
  ): Promise<ScrapedTrackMetadata | null>;
  scrapeArtist(
    query: ArtistScrapeQuery,
    options?: ScraperRequestOptions,
  ): Promise<ScrapedArtistProfile | null>;
  scrapeAlbum(
    query: AlbumScrapeQuery,
    options?: ScraperRequestOptions,
  ): Promise<ScrapedAlbumProfile | null>;
  fetchImage(url: string): Promise<ScrapedImagePayload | null>;
}

const serverFnScraperTransport: ScraperTransport = {
  listProviders: () => listScraperProvidersFn(),
  searchTracks: (query, options) =>
    searchScrapedTracksFn({
      data: {
        ...query,
        provider: options?.provider,
        cookie: options?.cookie,
      },
    }),
  scrapeTrackMetadata: (query, options) =>
    scrapeTrackMetadataFn({
      data: {
        ...query,
        provider: options?.provider,
        cookie: options?.cookie,
      },
    }),
  scrapeArtist: (query, options) =>
    scrapeArtistProfileFn({
      data: {
        ...query,
        provider: options?.provider,
        cookie: options?.cookie,
      },
    }),
  scrapeAlbum: (query, options) =>
    scrapeAlbumProfileFn({
      data: {
        ...query,
        provider: options?.provider,
        cookie: options?.cookie,
      },
    }),
  fetchImage: (url) => fetchScraperImageFn({ data: { url } }),
};

export const scraperClient: ScraperTransport = serverFnScraperTransport;

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
