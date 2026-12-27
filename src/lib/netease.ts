import type {
  NeteaseAlbumDTO,
  NeteaseArtistDTO,
  NeteaseAudioLevel,
  NeteaseHomeRecommendations,
  NeteaseLyricsDTO,
  NeteaseMusicCloudPage,
  NeteasePlaylistDTO,
  NeteaseTrackDTO,
  NeteaseTrackQualityOption,
  NeteaseTrackUrlResult,
  NeteaseUserPlaylistItem,
  NeteaseUserPlaylistsPage,
  NeteaseUserProfileDTO,
} from "@/lib/netease-core/types";
import { NETEASE_AUDIO_LEVELS } from "@/lib/netease-core/types";
import { assertServerPayload, isRecord } from "@/lib/server-fn-guard";
import {
  downloadNeteaseTrackFn,
  getHomeRecommendationsFn,
  getMusicCloudFn,
  getNeteaseAlbumTracksFn,
  getNeteaseArtistTopSongsFn,
  getNeteaseLyricsFn,
  getNeteasePlaylistFn,
  getNeteaseTrackQualitiesFn,
  getNeteaseTrackUrlFn,
  getUserPlaylistsFn,
  getUserProfileFn,
  reportListeningFn,
  searchNeteaseAlbumsFn,
  searchNeteaseArtistsFn,
  searchNeteaseFn,
} from "@/server/netease";

export { NETEASE_AUDIO_LEVELS };
export type {
  NeteaseAlbumDTO,
  NeteaseArtistDTO,
  NeteaseAudioLevel,
  NeteaseHomeRecommendations,
  NeteaseLyricsDTO,
  NeteaseMusicCloudPage,
  NeteasePlaylistDTO,
  NeteaseTrackDTO,
  NeteaseTrackQualityOption,
  NeteaseTrackUrlResult,
  NeteaseUserPlaylistItem,
  NeteaseUserPlaylistsPage,
  NeteaseUserProfileDTO,
};

export interface NeteaseTransport {
  searchTracks(params: {
    keyword: string;
    limit?: number;
    offset?: number;
    cookie?: string;
  }): Promise<{ tracks: NeteaseTrackDTO[]; total: number }>;
  searchArtists(params: {
    keyword: string;
    limit?: number;
    offset?: number;
    cookie?: string;
  }): Promise<{ artists: NeteaseArtistDTO[]; total: number }>;
  searchAlbums(params: {
    keyword: string;
    limit?: number;
    offset?: number;
    cookie?: string;
  }): Promise<{ albums: NeteaseAlbumDTO[]; total: number }>;
  getArtistTopSongs(artistId: string, options?: { cookie?: string }): Promise<NeteaseTrackDTO[]>;
  getAlbumTracks(
    albumId: string,
    options?: { cookie?: string },
  ): Promise<{ album: NeteaseAlbumDTO | null; tracks: NeteaseTrackDTO[] }>;
  getTrackUrl(
    trackId: string,
    options?: { level?: NeteaseAudioLevel; cookie?: string },
  ): Promise<NeteaseTrackUrlResult>;
  getLyrics(trackId: string, options?: { cookie?: string }): Promise<NeteaseLyricsDTO | null>;
  getTrackQualities(
    trackId: string,
    options?: { cookie?: string; download?: boolean },
  ): Promise<NeteaseTrackQualityOption[]>;
  downloadTrack(
    trackId: string,
    options?: { level?: NeteaseAudioLevel; cookie?: string; cloud?: boolean; signal?: AbortSignal },
  ): Promise<Response>;
  getPlaylist(playlistId: string, cookie?: string): Promise<NeteasePlaylistDTO | null>;
  getUserPlaylists(params: {
    cookie: string;
    offset: number;
  }): Promise<NeteaseUserPlaylistsPage | null>;
  getMusicCloud(params: { cookie: string; offset: number }): Promise<NeteaseMusicCloudPage | null>;
  getHomeRecommendations(cookie: string): Promise<NeteaseHomeRecommendations | null>;
  getUserProfile(cookie: string): Promise<NeteaseUserProfileDTO | null>;
  reportListening(params: { id: string; time: number; cookie: string }): Promise<boolean>;
}

/**
 * Unified transport using TanStack Start Server Functions.
 * In packaged Tauri builds, `src/start.ts` automatically routes `/_serverFn/*`
 * requests to the bundled local Node.js server sidecar.
 */
const serverFnNeteaseTransport: NeteaseTransport = {
  searchTracks: async ({ keyword, limit = 20, offset = 0, cookie }) =>
    assertServerPayload(
      await searchNeteaseFn({ data: { keyword, limit, offset, cookie: cookie || undefined } }),
      (v): v is { tracks: NeteaseTrackDTO[]; total: number } =>
        isRecord(v) && Array.isArray(v.tracks) && typeof v.total === "number",
    ),
  searchArtists: async ({ keyword, limit = 20, offset = 0, cookie }) =>
    assertServerPayload(
      await searchNeteaseArtistsFn({
        data: { keyword, limit, offset, cookie: cookie || undefined },
      }),
      (v): v is { artists: NeteaseArtistDTO[]; total: number } =>
        isRecord(v) && Array.isArray(v.artists) && typeof v.total === "number",
    ),
  searchAlbums: async ({ keyword, limit = 20, offset = 0, cookie }) =>
    assertServerPayload(
      await searchNeteaseAlbumsFn({
        data: { keyword, limit, offset, cookie: cookie || undefined },
      }),
      (v): v is { albums: NeteaseAlbumDTO[]; total: number } =>
        isRecord(v) && Array.isArray(v.albums) && typeof v.total === "number",
    ),
  getArtistTopSongs: async (artistId, options) =>
    assertServerPayload(
      await getNeteaseArtistTopSongsFn({
        data: { artistId, cookie: options?.cookie || undefined },
      }),
      (v): v is NeteaseTrackDTO[] => Array.isArray(v),
    ),
  getAlbumTracks: async (albumId, options) =>
    assertServerPayload(
      await getNeteaseAlbumTracksFn({ data: { albumId, cookie: options?.cookie || undefined } }),
      (v): v is { album: NeteaseAlbumDTO | null; tracks: NeteaseTrackDTO[] } =>
        isRecord(v) && Array.isArray(v.tracks),
    ),
  getTrackUrl: async (trackId, options) =>
    assertServerPayload(
      await getNeteaseTrackUrlFn({
        data: {
          trackId,
          level: options?.level ?? "exhigh",
          cookie: options?.cookie || undefined,
        },
      }),
      (v): v is NeteaseTrackUrlResult => isRecord(v) && "url" in v,
    ),
  getLyrics: async (trackId, options) =>
    assertServerPayload(
      await getNeteaseLyricsFn({
        data: {
          trackId,
          cookie: options?.cookie || undefined,
        },
      }),
      (v): v is NeteaseLyricsDTO | null => v === null || (isRecord(v) && typeof v.lrc === "string"),
    ),
  getTrackQualities: async (trackId, options) =>
    assertServerPayload(
      await getNeteaseTrackQualitiesFn({
        data: {
          download: options?.download,
          trackId,
          cookie: options?.cookie || undefined,
        },
      }),
      (v): v is NeteaseTrackQualityOption[] => Array.isArray(v),
    ),
  downloadTrack: (trackId, options) =>
    downloadNeteaseTrackFn({
      data: {
        trackId,
        cloud: options?.cloud,
        level: options?.level ?? "exhigh",
        cookie: options?.cookie || undefined,
      },
      signal: options?.signal,
    }),
  getPlaylist: async (playlistId, cookie) =>
    assertServerPayload(
      await getNeteasePlaylistFn({ data: { playlistId, cookie } }),
      (v): v is NeteasePlaylistDTO | null =>
        v === null || (isRecord(v) && typeof v.id === "string" && Array.isArray(v.tracks)),
    ),
  getUserPlaylists: async ({ cookie, offset }) =>
    assertServerPayload(
      await getUserPlaylistsFn({ data: { cookie, offset } }),
      (v): v is NeteaseUserPlaylistsPage | null =>
        v === null || (isRecord(v) && Array.isArray(v.items)),
    ),
  getMusicCloud: async ({ cookie, offset }) =>
    assertServerPayload(
      await getMusicCloudFn({ data: { cookie, offset } }),
      (v): v is NeteaseMusicCloudPage | null =>
        v === null || (isRecord(v) && Array.isArray(v.tracks)),
    ),
  getHomeRecommendations: async (cookie) =>
    assertServerPayload(
      await getHomeRecommendationsFn({ data: { cookie } }),
      (v): v is NeteaseHomeRecommendations | null =>
        v === null || (isRecord(v) && ("radar" in v || "daily" in v)),
    ),
  getUserProfile: async (cookie) =>
    assertServerPayload(
      await getUserProfileFn({ data: { cookie } }),
      (v): v is NeteaseUserProfileDTO | null =>
        v === null || (isRecord(v) && typeof v.uid === "string" && typeof v.nickname === "string"),
    ),
  reportListening: async ({ id, time, cookie }) =>
    Boolean(await reportListeningFn({ data: { id, time, cookie } })),
};

export const neteaseClient: NeteaseTransport = serverFnNeteaseTransport;
