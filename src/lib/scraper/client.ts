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
import { assertServerPayload, isRecord } from "@/lib/server-fn-guard";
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
  listProviders: async () =>
    assertServerPayload(await listScraperProvidersFn(), (v): v is ScraperProviderMeta[] =>
      Array.isArray(v),
    ),
  searchTracks: async (query, options) =>
    assertServerPayload(
      await searchScrapedTracksFn({
        data: {
          ...query,
          provider: options?.provider,
          cookie: options?.cookie,
        },
      }),
      (v): v is ScrapedTrackMatch[] => Array.isArray(v),
    ),
  scrapeTrackMetadata: async (query, options) =>
    assertServerPayload(
      await scrapeTrackMetadataFn({
        data: {
          ...query,
          provider: options?.provider,
          cookie: options?.cookie,
        },
      }),
      (v): v is ScrapedTrackMetadata | null => v === null || isRecord(v),
    ),
  scrapeArtist: async (query, options) =>
    assertServerPayload(
      await scrapeArtistProfileFn({
        data: {
          ...query,
          provider: options?.provider,
          cookie: options?.cookie,
        },
      }),
      (v): v is ScrapedArtistProfile | null => v === null || isRecord(v),
    ),
  scrapeAlbum: async (query, options) =>
    assertServerPayload(
      await scrapeAlbumProfileFn({
        data: {
          ...query,
          provider: options?.provider,
          cookie: options?.cookie,
        },
      }),
      (v): v is ScrapedAlbumProfile | null => v === null || isRecord(v),
    ),
  fetchImage: async (url) =>
    assertServerPayload(
      await fetchScraperImageFn({ data: { url } }),
      (v): v is ScrapedImagePayload | null =>
        v === null || (isRecord(v) && typeof v.base64 === "string"),
    ),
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
