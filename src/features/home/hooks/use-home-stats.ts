import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { mergeLocalTrackVariants } from "@/features/local-music/utils/track-variants";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import { userProfileQueryOptions } from "@/features/netease/queries/netease-queries";
import { getEaseifyDb, type PlayHistoryItem, type Track } from "@/lib/db/db";

export interface HomeStats {
  localTrackCount: number;
  losslessCount: number;
  artistCount: number;
  albumCount: number;
  playlistCount: number;
  playlistFolderCount: number;
  localFolderCount: number;
  likedCount: number;
  likedArtistCount: number;
  likedAlbumCount: number;
  totalPlays: number;
  todayPlays: number;
  totalListenSec: number;
  uniquePlayedCount: number;
}

export function computeHomeStats(input: {
  tracks: readonly Track[];
  playlistCount: number;
  playlistFolderCount: number;
  localFolderCount: number;
  likedArtistCount?: number;
  likedAlbumCount?: number;
  history: readonly PlayHistoryItem[];
  now?: number;
}): HomeStats {
  const localRaw = input.tracks.filter((track) => track.source === "local");
  const localTracks = mergeLocalTrackVariants(localRaw);

  const artists = new Set<string>();
  const albums = new Set<string>();
  let losslessCount = 0;

  for (const track of localTracks) {
    if (track.audioQuality?.lossless) losslessCount += 1;
    for (const artist of track.artists) {
      const normalized = artist.trim();
      if (normalized) artists.add(normalized.toLowerCase());
    }
    const album = track.album.trim();
    if (album) albums.add(album.toLowerCase());
  }

  let likedCount = 0;
  for (const track of input.tracks) {
    if (track.liked) likedCount += 1;
  }

  const nowDate = new Date(input.now ?? Date.now());
  const startOfToday = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();

  let todayPlays = 0;
  let totalListenSec = 0;
  const uniquePlayedIds = new Set<string>();

  for (const item of input.history) {
    if (item.playedAt >= startOfToday) todayPlays += 1;
    if (typeof item.listenedSec === "number" && item.listenedSec > 0) {
      totalListenSec += item.listenedSec;
    }
    if (item.trackId) uniquePlayedIds.add(item.trackId);
  }

  return {
    localTrackCount: localTracks.length,
    losslessCount,
    artistCount: artists.size,
    albumCount: albums.size,
    playlistCount: input.playlistCount,
    playlistFolderCount: input.playlistFolderCount,
    localFolderCount: input.localFolderCount,
    likedCount,
    likedArtistCount: input.likedArtistCount ?? 0,
    likedAlbumCount: input.likedAlbumCount ?? 0,
    totalPlays: input.history.length,
    todayPlays,
    totalListenSec,
    uniquePlayedCount: uniquePlayedIds.size,
  };
}

export function formatListenDuration(totalSec: number): {
  hours: number;
  minutes: number;
} {
  const safe = Math.max(0, Math.floor(totalSec));
  const totalMinutes = Math.floor(safe / 60);
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

export function useHomeStats(): { stats: HomeStats | null; isLoading: boolean } {
  const stats = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return null;

    const [tracks, playlistCount, playlistFolderCount, localFolderCount, history, likedEntities] =
      await Promise.all([
        db.tracks.toArray(),
        db.playlists.count(),
        db.playlistFolders.count(),
        db.localFolders.count(),
        db.playHistory.toArray(),
        db.likedEntities.toArray(),
      ]);

    let likedArtistCount = 0;
    let likedAlbumCount = 0;
    for (const item of likedEntities) {
      if (item.kind === "artist") likedArtistCount += 1;
      else likedAlbumCount += 1;
    }

    return computeHomeStats({
      tracks,
      playlistCount,
      playlistFolderCount,
      localFolderCount,
      likedArtistCount,
      likedAlbumCount,
      history,
    });
  }, []);

  return {
    stats: stats ?? null,
    isLoading: stats === undefined,
  };
}

export function useHomeProfile() {
  const session = useNeteaseSession();
  const query = useQuery(userProfileQueryOptions(session));

  return {
    profile: query.data ?? null,
    isLoading: session.sessionId === null || (Boolean(session.cookie) && query.isPending),
    isFetching: query.isFetching,
    configured: Boolean(session.cookie),
    ready: session.sessionId !== null,
    expired: Boolean(session.cookie) && query.isSuccess && query.data === null,
    refetch: () => query.refetch(),
  };
}
