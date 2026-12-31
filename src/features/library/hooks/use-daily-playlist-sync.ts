import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  getNeteaseSession,
  useNeteaseSession,
} from "@/features/netease/hooks/use-home-recommendations";
import {
  homeRecommendationsQueryOptions,
  neteasePlaylistQueryOptions,
} from "@/features/netease/queries/netease-queries";
import {
  getDynamicPlaylistKind,
  getNeteaseRefreshCycleKey,
  msUntilNextNeteaseRefresh,
  needsDynamicPlaylistSync,
  PRIVATE_RADAR_DEFAULT_NAME,
  shouldNormalizeRadarTitle,
} from "@/features/library/utils/daily-sync";
import { PRIVATE_RADAR_PLAYLIST_ID } from "@/features/library/utils/playlist-id";
import { type EaseifyDB, getEaseifyDb, type Playlist } from "@/lib/db/db";
import type { NeteaseTrackDTO } from "@/lib/netease";
import { replacePlaylistTracks } from "./append-imported-tracks";

export interface SyncDynamicPlaylistResult {
  updated: boolean;
  count: number;
  cycleKey: string;
  name?: string;
}

export async function syncDynamicPlaylist(
  db: EaseifyDB,
  client: QueryClient,
  playlist: Playlist,
  cookie: string,
  options?: { force?: boolean; now?: number },
): Promise<SyncDynamicPlaylistResult> {
  const kind = getDynamicPlaylistKind(playlist.sourceId);
  const now = options?.now ?? Date.now();
  const cycleKey = getNeteaseRefreshCycleKey(now);

  if (!kind) {
    return { updated: false, count: 0, cycleKey };
  }
  if (!cookie) {
    throw new Error("请先在设置中配置并启用网易云 MUSIC_U Cookie");
  }
  if (!options?.force && playlist.lastSyncedCycle === cycleKey) {
    return { updated: false, count: 0, cycleKey };
  }

  const session = { cookie, sessionId: getNeteaseSession(cookie).id };

  if (kind === "daily") {
    const queryOpts = homeRecommendationsQueryOptions(session);
    if (options?.force) {
      await client.invalidateQueries({ queryKey: queryOpts.queryKey });
    }
    const recommendations = await client.fetchQuery(queryOpts);
    if (recommendations === null) {
      throw new Error("网易云登录已失效，请重新配置 MUSIC_U Cookie");
    }
    const tracks = recommendations.daily;
    if (!tracks?.length) {
      throw new Error("暂时无法获取今日每日推荐歌曲");
    }

    const count = await db.transaction(
      "rw",
      [db.playlists, db.tracks, db.playlistTracks, db.dailyRecommendationHistory],
      async () => {
        const current = await db.playlists.get(playlist.id);
        if (!current) return null;

        await db.dailyRecommendationHistory.put({
          dateKey: cycleKey,
          tracks,
          syncedAt: now,
        });

        const nextCount = await replacePlaylistTracks(db, playlist.id, tracks, now);
        await db.playlists.update(playlist.id, {
          coverUrl: tracks[0]?.coverUrl ?? current.coverUrl,
          description: `网易云音乐每日推荐（更新于 ${cycleKey}）`,
          lastSyncedCycle: cycleKey,
          updatedAt: now,
        });
        return nextCount;
      },
    );

    return { updated: count !== null, count: count ?? 0, cycleKey, name: playlist.name };
  }

  // kind === "radar"
  const playlistOpts = neteasePlaylistQueryOptions(PRIVATE_RADAR_PLAYLIST_ID, session);
  const homeOpts = homeRecommendationsQueryOptions(session);
  if (options?.force) {
    await Promise.all([
      client.invalidateQueries({ queryKey: playlistOpts.queryKey }),
      client.invalidateQueries({ queryKey: homeOpts.queryKey }),
    ]);
  }

  const fetchedPlaylist = await client.fetchQuery(playlistOpts).catch(() => null);
  let tracks: NeteaseTrackDTO[] | null = fetchedPlaylist?.tracks?.length
    ? fetchedPlaylist.tracks
    : null;
  let coverUrl = fetchedPlaylist?.coverUrl;

  if (!tracks) {
    const recommendations = await client.fetchQuery(homeOpts).catch(() => null);
    if (recommendations === null) {
      throw new Error("网易云登录已失效，请重新配置 MUSIC_U Cookie");
    }
    tracks = recommendations.radar?.length ? recommendations.radar : null;
    coverUrl = coverUrl ?? tracks?.[0]?.coverUrl;
  }

  if (!tracks?.length) {
    throw new Error("暂时无法获取最新私人雷达曲目");
  }

  const result = await db.transaction(
    "rw",
    [db.playlists, db.tracks, db.playlistTracks],
    async () => {
      const current = await db.playlists.get(playlist.id);
      if (!current) return null;

      const nextCount = await replacePlaylistTracks(db, playlist.id, tracks, now);
      const nextName = shouldNormalizeRadarTitle(current.name)
        ? PRIVATE_RADAR_DEFAULT_NAME
        : current.name;
      await db.playlists.update(playlist.id, {
        ...(nextName !== current.name ? { name: nextName } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        lastSyncedCycle: cycleKey,
        updatedAt: now,
      });
      return { count: nextCount, name: nextName };
    },
  );

  return {
    updated: result !== null,
    count: result?.count ?? 0,
    cycleKey,
    name: result?.name ?? playlist.name,
  };
}

export function useDailyPlaylistAutoSync(client: QueryClient, playlists: Playlist[]): void {
  const { cookie, ready } = useNeteaseSession();
  const playlistsRef = useRef(playlists);
  playlistsRef.current = playlists;
  const syncingRef = useRef(false);

  const runSync = useCallback(async () => {
    if (!ready || !cookie || syncingRef.current) return;
    const db = getEaseifyDb();
    if (!db) return;

    const now = Date.now();
    const cycleKey = getNeteaseRefreshCycleKey(now);
    const due = playlistsRef.current.filter((item) => needsDynamicPlaylistSync(item, cycleKey));
    if (due.length === 0) return;

    syncingRef.current = true;
    try {
      for (const playlist of due) {
        try {
          await syncDynamicPlaylist(db, client, playlist, cookie, { now });
        } catch {
          // Keep existing tracks untouched on transient network/auth errors.
        }
      }
    } finally {
      syncingRef.current = false;
    }
  }, [client, cookie, ready]);

  // Trigger on startup, cookie activation, or newly imported dynamic playlists.
  const pendingCycleKey = getNeteaseRefreshCycleKey();
  const hasDuePlaylists = playlists.some((item) => needsDynamicPlaylistSync(item, pendingCycleKey));

  // Defer initial background sync briefly so startup navigation and profile loading
  // are never queued behind dynamic playlist sync requests.
  useEffect(() => {
    if (!hasDuePlaylists) return;
    const timerId = window.setTimeout(() => {
      void runSync();
    }, 1500);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [hasDuePlaylists, runSync]);

  // Trigger when returning to the app or crossing the next 06:00 Beijing Time refresh boundary.
  useEffect(() => {
    if (typeof window === "undefined" || !ready || !cookie) return;

    let timerId: number | null = null;

    const scheduleNextBoundary = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      const delay = msUntilNextNeteaseRefresh();
      timerId = window.setTimeout(() => {
        timerId = null;
        void runSync().finally(scheduleNextBoundary);
      }, delay);
    };

    const handleResume = () => {
      if (document.visibilityState === "hidden") return;
      void runSync();
    };

    scheduleNextBoundary();
    window.addEventListener("focus", handleResume);
    document.addEventListener("visibilitychange", handleResume);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener("focus", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [cookie, ready, runSync]);
}

export function useRefreshDynamicPlaylist(playlist: Playlist | null | undefined) {
  const { cookie } = useNeteaseSession();
  const client = useQueryClient();
  const kind = getDynamicPlaylistKind(playlist?.sourceId);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!playlist || !kind) return null;
      const db = getEaseifyDb();
      if (!db) throw new Error("本地音乐库不可用");
      return syncDynamicPlaylist(db, client, playlist, cookie, { force: true });
    },
    retry: false,
    onSuccess(result) {
      if (!result || !playlist) return;
      toast.success(`已刷新「${result.name ?? playlist.name}」，共 ${result.count} 首歌曲`);
    },
    onError(error) {
      toast.error(error instanceof Error ? error.message : "刷新歌单失败，请稍后重试");
    },
  });

  return {
    canRefresh: kind !== null,
    isRefreshing: mutation.isPending,
    refresh: () => {
      if (!mutation.isPending) mutation.mutate();
    },
  };
}
