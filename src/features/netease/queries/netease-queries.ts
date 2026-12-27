import { queryOptions } from "@tanstack/react-query";
import { neteaseClient, type NeteaseAudioLevel } from "@/lib/netease";
import { getFreshnessPolicy } from "@/lib/query-freshness";

export const neteaseKeys = {
  all: ["netease"] as const,
  search: (keyword: string) => [...neteaseKeys.all, "search", keyword] as const,
  playlist: (playlistId: string) => [...neteaseKeys.all, "playlist", playlistId] as const,
};

export function neteaseSearchQueryOptions(keyword: string) {
  const normalized = keyword.trim();
  return queryOptions({
    queryKey: neteaseKeys.search(normalized),
    queryFn: () => neteaseClient.searchTracks({ keyword: normalized }),
    enabled: normalized.length > 0,
    ...getFreshnessPolicy("STANDARD"),
  });
}

export function neteasePlaylistQueryOptions(playlistId: string, session?: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.playlist(playlistId), session?.sessionId ?? null],
    queryFn: async () => {
      const list = await neteaseClient.getPlaylist(playlistId, session?.cookie || undefined);
      if (!list) throw new Error("无法读取完整歌单");
      return list;
    },
    retry: false,
    enabled: playlistId.length > 0,
    ...getFreshnessPolicy("STANDARD"),
  });
}

type Session = { cookie: string; sessionId: number | null };
export function homeRecommendationsQueryOptions(session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "home", session.sessionId],
    enabled: Boolean(session.cookie) && session.sessionId !== null,
    queryFn: () => neteaseClient.getHomeRecommendations(session.cookie),
    ...getFreshnessPolicy("SHORT"),
    retry: false,
  });
}

export function userProfileQueryOptions(session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "user-profile", session.sessionId],
    enabled: Boolean(session.cookie) && session.sessionId !== null,
    queryFn: () => neteaseClient.getUserProfile(session.cookie),
    ...getFreshnessPolicy("LONG"),
    retry: false,
  });
}
export function playbackOptions(id: string, level: NeteaseAudioLevel, session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "playback", id, level, session.sessionId],
    queryFn: () => neteaseClient.getTrackUrl(id, { level, cookie: session.cookie || undefined }),
    ...getFreshnessPolicy("REALTIME"),
    retry: false,
  });
}
export function qualityOptionsFor(id: string, session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "qualities", id, session.sessionId],
    enabled: !!id && session.sessionId !== null,
    queryFn: () => neteaseClient.getTrackQualities(id, { cookie: session.cookie || undefined }),
    ...getFreshnessPolicy("STANDARD"),
    refetchOnWindowFocus: false,
    retry: false,
  });
}
export function downloadQualityOptionsFor(id: string, session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "download-qualities", id, session.sessionId],
    enabled: !!id && session.sessionId !== null,
    queryFn: () =>
      neteaseClient.getTrackQualities(id, { cookie: session.cookie || undefined, download: true }),
    ...getFreshnessPolicy("SHORT"),
    refetchOnWindowFocus: false,
    retry: false,
  });
}
export function lyricsOptions(id: string, session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "lyrics-text", id, session.sessionId],
    queryFn: async () => {
      const result = await neteaseClient.getLyrics(id, { cookie: session.cookie || undefined });
      if (!result?.lrc) throw new Error("暂无歌词");
      return result;
    },
    ...getFreshnessPolicy("STATIC"),
    retry: false,
  });
}
export function albumOptions(id: string, session: Session) {
  return queryOptions({
    queryKey: [...neteaseKeys.all, "album", id, session.sessionId],
    queryFn: async () => {
      const result = await neteaseClient.getAlbumTracks(id, {
        cookie: session.cookie || undefined,
      });
      if (!result.tracks.length) throw new Error("未获取到专辑曲目");
      return result;
    },
    ...getFreshnessPolicy("LONG"),
    retry: false,
  });
}
