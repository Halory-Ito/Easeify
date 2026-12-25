import { queryOptions } from "@tanstack/react-query";
import { neteaseClient } from "@/lib/netease";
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

export function neteasePlaylistQueryOptions(playlistId: string) {
  return queryOptions({
    queryKey: neteaseKeys.playlist(playlistId),
    queryFn: () => neteaseClient.getPlaylist(playlistId),
    enabled: playlistId.length > 0,
    ...getFreshnessPolicy("STANDARD"),
  });
}
