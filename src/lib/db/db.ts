import Dexie, { type EntityTable } from "dexie";
import type {
  AlbumSong,
  ScrapedTrackMatch,
  ScrapedArtistIntroduction,
  ScraperProviderId,
} from "@/lib/scraper/types";

export type TrackSource = "netease" | "local";

export type AudioQualityTier = "hi-res" | "lossless" | "hq" | "standard";

export interface AudioQuality {
  tier: AudioQualityTier;
  /** Short badge label, e.g. "Hi-Res", "SQ", "HQ", "STD" */
  badge: string;
  /** Normalized format label, e.g. "FLAC", "MP3", "WAV", "AAC", "OGG", "OPUS" */
  format: string;
  codec?: string;
  lossless: boolean;
  /** Bitrate in kbps (rounded) */
  bitrateKbps?: number;
  /** Sample rate in Hz, e.g. 44100, 96000 */
  sampleRate?: number;
  /** Bit depth, e.g. 16, 24 */
  bitDepth?: number;
  channels?: number;
  /** File size in bytes */
  fileSize?: number;
}

export interface Track {
  onlineMatch?: ScrapedTrackMatch;
  /** Stable local ID, e.g. `netease:12345` or `local:<fingerprint>` */
  id: string;
  source: TrackSource;
  sourceId: string;
  title: string;
  artists: string[];
  album: string;
  /** Remote URL for streaming sources; local tracks store cover Blob in `covers` table */
  coverUrl?: string;
  hasCover?: boolean;
  hasLyrics?: boolean;
  durationSec: number;
  audioQuality?: AudioQuality;
  fileName?: string;
  /** References `LocalFolderRecord.id` when imported from a configured local folder */
  folderId?: string;
  liked: boolean;
  addedAt: number;
}

export interface Playlist {
  sidebarOrder?: number;
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  hasCover?: boolean;
  /** Optional parent `PlaylistFolder.id` (`undefined` means root level) */
  folderId?: string;
  source: "local" | "netease";
  sourceId?: string;
  /** Last synced daily refresh cycle key (YYYY-MM-DD, 06:00 UTC+8 cutoff) for dynamic playlists */
  lastSyncedCycle?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PlaylistFolder {
  id: string;
  name: string;
  description?: string;
  /** Optional parent `PlaylistFolder.id` for arbitrary nesting (`undefined` means root level) */
  parentId?: string;
  hasCover?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PlaylistTrack {
  id?: number;
  playlistId: string;
  trackId: string;
  position: number;
  addedAt: number;
}

export interface LyricCache {
  trackId: string;
  lrc: string;
  romalrc?: string;
  tlyric?: string;
  yrc?: string;
  updatedAt: number;
}

export interface PlayHistoryItem {
  id?: number;
  trackId: string;
  playedAt: number;
  listenedSec?: number;
  onlineTrack?: Track;
}

export interface CoverRecord {
  trackId: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

export interface LocalFileRecord {
  trackId: string;
  /** Real OS absolute file path when running in Tauri desktop (streamed via `asset://`) */
  filePath?: string;
  /** Relative path within its configured local folder, using `/` separators */
  relativePath?: string;
  /** Stored when imported via `<input type="file">` or drag-and-drop */
  fileBlob?: Blob;
  /** Stored when imported via File System Access API (zero-copy) */
  fileHandle?: FileSystemFileHandle;
  mimeType: string;
  fileSize: number;
  fileName: string;
  updatedAt: number;
}

export interface LocalFolderRecord {
  id: string;
  name: string;
  /** Real OS absolute directory path when running in Tauri desktop */
  dirPath?: string;
  dirHandle?: FileSystemDirectoryHandle;
  trackCount: number;
  lastScannedAt: number;
  addedAt: number;
}

export interface AppAssetRecord {
  key: string;
  name: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

export interface ArtistProfileRecord {
  /** Local artist display name (primary key) */
  name: string;
  provider: ScraperProviderId;
  providerId: string;
  aliases: string[];
  avatarUrl?: string;
  coverUrl?: string;
  briefDesc?: string;
  introduction: ScrapedArtistIntroduction[];
  musicCount?: number;
  albumCount?: number;
  updatedAt: number;
}

export interface AlbumProfileRecord {
  /** Stable key built via `buildAlbumProfileKey(name, artist)` */
  key: string;
  name: string;
  artists: string[];
  provider: ScraperProviderId;
  providerId: string;
  coverUrl?: string;
  description?: string;
  company?: string;
  subType?: string;
  publishTime?: number;
  songs?: AlbumSong[];
  trackCount?: number;
  updatedAt: number;
}

export function buildAlbumProfileKey(albumName: string, artist?: string): string {
  const normalizedAlbum = albumName.trim().toLowerCase();
  const normalizedArtist = artist?.trim().toLowerCase();
  return normalizedArtist ? `${normalizedAlbum}::${normalizedArtist}` : normalizedAlbum;
}

export interface DailyRecommendationTrack {
  id: string;
  title: string;
  artists: string[];
  album: string;
  coverUrl?: string;
  durationSec: number;
}

export interface DailyRecommendationSnapshot {
  /** Refresh cycle date key in YYYY-MM-DD (Beijing time, 06:00 cutoff) */
  dateKey: string;
  tracks: DailyRecommendationTrack[];
  syncedAt: number;
}

export interface ScrapeFailure {
  key: string;
  kind: "track" | "artist" | "album";
  name: string;
  artist?: string;
  trackId?: string;
  providerTrackId?: string;
  attempts: number;
  reason: string;
  updatedAt: number;
}

export type LikedEntityKind = "artist" | "album";

export interface LikedEntityRecord {
  /** Stable key, e.g. `artist:local:<name>` or `album:netease:<id>` */
  key: string;
  kind: LikedEntityKind;
  source: TrackSource;
  name: string;
  /** Optional primary artist name when `kind === "album"` */
  artist?: string;
  /** Online provider ID when `source === "netease"` */
  providerId?: string;
  coverUrl?: string;
  /** Local track ID used to resolve fallback cover blob when local */
  coverTrackId?: string;
  likedAt: number;
}

export class EaseifyDB extends Dexie {
  scrapeFailures!: EntityTable<ScrapeFailure, "key">;
  dailyRecommendationHistory!: EntityTable<DailyRecommendationSnapshot, "dateKey">;
  likedEntities!: EntityTable<LikedEntityRecord, "key">;
  tracks!: EntityTable<Track, "id">;
  playlists!: EntityTable<Playlist, "id">;
  playlistFolders!: EntityTable<PlaylistFolder, "id">;
  playlistTracks!: EntityTable<PlaylistTrack, "id">;
  lyrics!: EntityTable<LyricCache, "trackId">;
  playHistory!: EntityTable<PlayHistoryItem, "id">;
  covers!: EntityTable<CoverRecord, "trackId">;
  localFiles!: EntityTable<LocalFileRecord, "trackId">;
  localFolders!: EntityTable<LocalFolderRecord, "id">;
  appAssets!: EntityTable<AppAssetRecord, "key">;
  artistProfiles!: EntityTable<ArtistProfileRecord, "name">;
  albumProfiles!: EntityTable<AlbumProfileRecord, "key">;

  constructor() {
    super("easeify");
    this.version(1).stores({
      tracks: "id, source, sourceId, liked, addedAt",
      playlists: "id, source, sourceId, updatedAt",
      playlistTracks: "++id, playlistId, trackId, [playlistId+trackId], position",
      lyrics: "trackId, updatedAt",
      playHistory: "++id, trackId, playedAt",
    });

    this.version(2).stores({
      tracks: "id, source, sourceId, liked, addedAt",
      playlists: "id, source, sourceId, updatedAt",
      playlistTracks: "++id, playlistId, trackId, [playlistId+trackId], position",
      lyrics: "trackId, updatedAt",
      playHistory: "++id, trackId, playedAt",
      covers: "trackId, updatedAt",
      localFiles: "trackId, updatedAt",
    });

    this.version(3).stores({
      tracks: "id, source, sourceId, folderId, liked, addedAt",
      playlists: "id, source, sourceId, folderId, updatedAt",
      playlistFolders: "id, parentId, updatedAt",
      playlistTracks: "++id, playlistId, trackId, [playlistId+trackId], position",
      lyrics: "trackId, updatedAt",
      playHistory: "++id, trackId, playedAt",
      covers: "trackId, updatedAt",
      localFiles: "trackId, updatedAt",
      localFolders: "id, addedAt, lastScannedAt",
    });

    this.version(4).stores({
      tracks: "id, source, sourceId, folderId, liked, addedAt",
      playlists: "id, source, sourceId, folderId, updatedAt",
      playlistFolders: "id, parentId, updatedAt",
      playlistTracks: "++id, playlistId, trackId, [playlistId+trackId], position",
      lyrics: "trackId, updatedAt",
      playHistory: "++id, trackId, playedAt",
      covers: "trackId, updatedAt",
      localFiles: "trackId, updatedAt",
      localFolders: "id, addedAt, lastScannedAt",
      appAssets: "key, updatedAt",
    });

    this.version(5).stores({
      tracks: "id, source, sourceId, folderId, liked, addedAt",
      playlists: "id, source, sourceId, folderId, updatedAt",
      playlistFolders: "id, parentId, updatedAt",
      playlistTracks: "++id, playlistId, trackId, [playlistId+trackId], position",
      lyrics: "trackId, updatedAt",
      playHistory: "++id, trackId, playedAt",
      covers: "trackId, updatedAt",
      localFiles: "trackId, updatedAt",
      localFolders: "id, addedAt, lastScannedAt",
      appAssets: "key, updatedAt",
      artistProfiles: "name, provider, updatedAt",
      albumProfiles: "key, name, provider, updatedAt",
    });
    this.version(6).stores({ scrapeFailures: "key, updatedAt" });
    this.version(7).stores({ dailyRecommendationHistory: "dateKey, syncedAt" });
    this.version(8).stores({ likedEntities: "key, kind, likedAt" });
  }
}

let dbInstance: EaseifyDB | null = null;

/**
 * Returns the browser-only Dexie database instance.
 * Never call this inside `src/server/` or SSR execution paths.
 */
export function getEaseifyDb(): EaseifyDB | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (!dbInstance) {
    dbInstance = new EaseifyDB();
  }
  return dbInstance;
}
