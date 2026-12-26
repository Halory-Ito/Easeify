import {
  downloadNeteaseTrackFn,
  getNeteaseAlbumTracksFn,
  getNeteaseArtistTopSongsFn,
  getNeteaseLyricsFn,
  getNeteasePlaylistFn,
  getNeteaseTrackQualitiesFn,
  getNeteaseTrackUrlFn,
  NETEASE_AUDIO_LEVELS,
  type NeteaseAlbumDTO,
  type NeteaseArtistDTO,
  type NeteaseAudioLevel,
  type NeteaseLyricsDTO,
  type NeteasePlaylistDTO,
  type NeteaseTrackDTO,
  type NeteaseTrackQualityOption,
  type NeteaseTrackUrlResult,
  searchNeteaseAlbumsFn,
  searchNeteaseArtistsFn,
  searchNeteaseFn,
} from "@/server/netease";

export { NETEASE_AUDIO_LEVELS };
export type {
  NeteaseAlbumDTO,
  NeteaseArtistDTO,
  NeteaseAudioLevel,
  NeteaseLyricsDTO,
  NeteasePlaylistDTO,
  NeteaseTrackDTO,
  NeteaseTrackQualityOption,
  NeteaseTrackUrlResult,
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
    options?: { level?: NeteaseAudioLevel; cookie?: string; signal?: AbortSignal },
  ): Promise<Response>;
  getPlaylist(playlistId: string, cookie?: string): Promise<NeteasePlaylistDTO | null>;
}

/**
 * Default Web transport using TanStack Start Server Functions.
 * When packaging with Tauri v2, swap this transport to `@tauri-apps/plugin-http`
 * without changing any feature or UI code.
 */
const webNeteaseTransport: NeteaseTransport = {
  searchTracks: ({ keyword, limit = 20, offset = 0, cookie }) =>
    searchNeteaseFn({ data: { keyword, limit, offset, cookie: cookie || undefined } }),
  searchArtists: ({ keyword, limit = 20, offset = 0, cookie }) =>
    searchNeteaseArtistsFn({ data: { keyword, limit, offset, cookie: cookie || undefined } }),
  searchAlbums: ({ keyword, limit = 20, offset = 0, cookie }) =>
    searchNeteaseAlbumsFn({ data: { keyword, limit, offset, cookie: cookie || undefined } }),
  getArtistTopSongs: (artistId, options) =>
    getNeteaseArtistTopSongsFn({ data: { artistId, cookie: options?.cookie || undefined } }),
  getAlbumTracks: (albumId, options) =>
    getNeteaseAlbumTracksFn({ data: { albumId, cookie: options?.cookie || undefined } }),
  getTrackUrl: (trackId, options) =>
    getNeteaseTrackUrlFn({
      data: {
        trackId,
        level: options?.level ?? "exhigh",
        cookie: options?.cookie || undefined,
      },
    }),
  getLyrics: (trackId, options) =>
    getNeteaseLyricsFn({
      data: {
        trackId,
        cookie: options?.cookie || undefined,
      },
    }),
  getTrackQualities: (trackId, options) =>
    getNeteaseTrackQualitiesFn({
      data: {
        download: options?.download,
        trackId,
        cookie: options?.cookie || undefined,
      },
    }),
  downloadTrack: (trackId, options) =>
    downloadNeteaseTrackFn({
      data: {
        trackId,
        level: options?.level ?? "exhigh",
        cookie: options?.cookie || undefined,
      },
      signal: options?.signal,
    }),
  getPlaylist: (playlistId, cookie) => getNeteasePlaylistFn({ data: { playlistId, cookie } }),
};

export const neteaseClient: NeteaseTransport = webNeteaseTransport;
