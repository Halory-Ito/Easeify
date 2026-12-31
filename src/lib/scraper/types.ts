export type ScraperProviderId = "netease";

export interface ScraperProviderMeta {
  id: ScraperProviderId;
  name: string;
  description: string;
}

export interface ScraperRequestOptions {
  provider?: ScraperProviderId;
  cookie?: string;
}

export interface TrackScrapeQuery {
  title: string;
  artists?: string[];
  album?: string;
  durationSec?: number;
  limit?: number;
}

export interface ArtistScrapeQuery {
  name: string;
}

export interface AlbumScrapeQuery {
  name: string;
  artist?: string;
}

export interface AlbumSong {
  providerId: string;
  title: string;
  artists: string[];
  durationSec: number;
}

export interface ScrapedTrackMatch {
  aliases?: string[];
  translations?: string[];
  publishTime?: number;
  genres?: string[];
  credits?: { role: string; name: string }[];
  provider: ScraperProviderId;
  providerId: string;
  title: string;
  artists: string[];
  album: string;
  albumId?: string;
  coverUrl?: string;
  durationSec: number;
  /** 0..100 match confidence score */
  score: number;
}

export interface ScrapedLyrics {
  provider: ScraperProviderId;
  providerTrackId: string;
  lrc: string;
  tlyric?: string;
  romalrc?: string;
  yrc?: string;
}

export interface ScrapedTrackMetadata {
  match: ScrapedTrackMatch;
  lyrics: ScrapedLyrics | null;
}

export interface ScrapedArtistIntroduction {
  title: string;
  content: string;
}

export interface ScrapedArtistProfile {
  provider: ScraperProviderId;
  providerId: string;
  name: string;
  aliases: string[];
  avatarUrl?: string;
  coverUrl?: string;
  briefDesc?: string;
  introduction: ScrapedArtistIntroduction[];
  musicCount?: number;
  albumCount?: number;
  scrapedAt: number;
}

export interface ScrapedAlbumProfile {
  provider: ScraperProviderId;
  providerId: string;
  name: string;
  artists: string[];
  coverUrl?: string;
  description?: string;
  company?: string;
  subType?: string;
  publishTime?: number;
  songs?: AlbumSong[];
  trackCount?: number;
  scrapedAt: number;
}

/**
 * Provider-agnostic metadata scraper adapter contract.
 * All upper-layer services, hooks, and UI components must depend only on this interface
 * and its normalized DTOs rather than any third-party music API SDK.
 */
export interface MetadataScraperAdapter {
  readonly id: ScraperProviderId;
  readonly name: string;
  readonly description: string;

  searchTracks(
    query: TrackScrapeQuery,
    options?: { cookie?: string },
  ): Promise<ScrapedTrackMatch[]>;

  matchTrack?(
    query: TrackScrapeQuery,
    options?: { cookie?: string },
  ): Promise<ScrapedTrackMatch | null>;

  getTrackDetail(id: string, options?: { cookie?: string }): Promise<ScrapedTrackMatch | null>;

  getTrackLyrics(
    providerTrackId: string,
    options?: { cookie?: string },
  ): Promise<ScrapedLyrics | null>;

  scrapeArtist(
    query: ArtistScrapeQuery,
    options?: { cookie?: string },
  ): Promise<ScrapedArtistProfile | null>;

  scrapeAlbum(
    query: AlbumScrapeQuery,
    options?: { cookie?: string },
  ): Promise<ScrapedAlbumProfile | null>;
}
