import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useMemo, useState } from "react";
import { clearCachedHomeProfileMedia } from "@/features/home/hooks/use-home-profile-media";
import {
  clearCachedHomeProfile,
  readCachedHomeProfile,
  writeCachedHomeProfile,
} from "@/features/home/utils/home-profile-cache";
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
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [mediaRefreshRevision, setMediaRefreshRevision] = useState(0);

  const cachedProfile = useMemo(
    () => (session.ready && session.cookie ? readCachedHomeProfile(session.cookie) : null),
    [session.ready, session.cookie],
  );

  const baseOptions = userProfileQueryOptions(session);
  const query = useQuery({
    ...baseOptions,
    ...(cachedProfile
      ? {
          initialData: cachedProfile,
          initialDataUpdatedAt: 0,
        }
      : {}),
  });

  // Persist fresh profile responses or clear stale cache when cookie is cleared / expired.
  useEffect(() => {
    if (!session.ready) return;

    if (!session.cookie) {
      clearCachedHomeProfile();
      void clearCachedHomeProfileMedia();
      return;
    }

    if (query.dataUpdatedAt === 0) return;

    if (query.data) {
      writeCachedHomeProfile(session.cookie, query.data);
    } else if (query.isSuccess && query.data === null) {
      clearCachedHomeProfile();
      void clearCachedHomeProfileMedia();
    }
  }, [session.ready, session.cookie, query.data, query.dataUpdatedAt, query.isSuccess]);

  const refetch = useCallback(async () => {
    setManualRefreshing(true);
    try {
      await query.refetch();
      setMediaRefreshRevision((prev) => prev + 1);
    } finally {
      setManualRefreshing(false);
    }
  }, [query]);

  const profile = query.data ?? null;
  const hasCachedProfile = Boolean(cachedProfile);
  const isLoading =
    !session.ready || (Boolean(session.cookie) && !hasCachedProfile && query.isPending);
  const profileSettled =
    session.ready && (!session.cookie || query.dataUpdatedAt > 0 || query.isError);

  return {
    profile,
    isLoading,
    isFetching: manualRefreshing,
    configured: Boolean(session.cookie),
    ready: session.ready,
    profileSettled,
    expired:
      Boolean(session.cookie) && query.dataUpdatedAt > 0 && query.isSuccess && query.data === null,
    mediaRefreshRevision,
    refetch,
  };
}
