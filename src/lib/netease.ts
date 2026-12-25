import {
  getNeteasePlaylistFn,
  getNeteaseTrackUrlFn,
  type NeteasePlaylistDTO,
  type NeteaseTrackDTO,
  searchNeteaseFn,
} from "@/server/netease";

export type { NeteasePlaylistDTO, NeteaseTrackDTO };

export interface NeteaseTransport {
  searchTracks(params: {
    keyword: string;
    limit?: number;
    offset?: number;
  }): Promise<{ tracks: NeteaseTrackDTO[]; total: number }>;
  getTrackUrl(trackId: string): Promise<{ url: string | null }>;
  getPlaylist(playlistId: string): Promise<NeteasePlaylistDTO | null>;
}

/**
 * Default Web transport using TanStack Start Server Functions.
 * When packaging with Tauri v2, swap this transport to `@tauri-apps/plugin-http`
 * without changing any feature or UI code.
 */
const webNeteaseTransport: NeteaseTransport = {
  searchTracks: ({ keyword, limit = 20, offset = 0 }) =>
    searchNeteaseFn({ data: { keyword, limit, offset } }),
  getTrackUrl: (trackId) => getNeteaseTrackUrlFn({ data: { trackId } }),
  getPlaylist: (playlistId) => getNeteasePlaylistFn({ data: { playlistId } }),
};

export const neteaseClient: NeteaseTransport = webNeteaseTransport;
