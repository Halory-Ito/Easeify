import { scheduleAutoScrapeForTracks } from "@/features/scraper/utils/auto-scrape-runner";
import { cloudQuality } from "@/features/netease/utils/online-track";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import { getEaseifyDb } from "@/lib/db/db";
import { neteaseClient } from "@/lib/netease";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { appendImportedTrackIds } from "./append-imported-tracks";

export function useMusicCloud(enabled: boolean, close: () => void) {
  const { cookie, ready, sessionId } = useNeteaseSession();
  const query = useInfiniteQuery({
    queryKey: ["netease", "music-cloud", sessionId],
    enabled: enabled && ready && !!cookie,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await neteaseClient.getMusicCloud({ cookie, offset: pageParam });
      if (!page) throw new Error("请更新网易云登录信息");
      return page;
    },
    getNextPageParam: (page) => page.next,
    ...getFreshnessPolicy("STANDARD"),
    retry: false,
  });
  const uid = query.data?.pages[0]?.uid;
  const songs = new Map(
    query.data?.pages.flatMap((page) => page.tracks.map((track) => [track.id, track] as const)),
  );
  const action = useMutation({
    retry: false,
    mutationFn: async (ids: string[]) => {
      const db = getEaseifyDb();
      const tracks = [...songs.values()].filter((song) => ids.includes(song.id));
      if (!db || !uid || !tracks.length || tracks.length !== ids.length)
        throw new Error("请重新选择云盘歌曲");
      const sourceId = "cloud:" + uid;
      return db.transaction("rw", [db.playlists, db.playlistTracks, db.tracks], async () => {
        const current = await db.playlists.where("sourceId").equals(sourceId).first();
        const id = current?.id ?? "local-" + crypto.randomUUID();
        const now = Date.now();
        if (!current)
          await db.playlists.add({
            id,
            sourceId,
            name: "音乐云盘",
            source: "local",
            createdAt: now,
            updatedAt: now,
          });
        const added = await appendImportedTrackIds(db, id, tracks, now);
        const updates = tracks.flatMap((song) => {
          const audioQuality = cloudQuality(song.cloudFile);
          return audioQuality ? [{ key: "netease:" + song.id, changes: { audioQuality } }] : [];
        });
        if (updates.length) await db.tracks.bulkUpdate(updates);
        if (added.length) await db.playlists.update(id, { updatedAt: now });
        const records = await db.tracks.bulkGet(added);
        return { count: added.length, tracks: records.filter((track) => track !== undefined) };
      });
    },
    onSuccess({ count, tracks }) {
      void scheduleAutoScrapeForTracks(tracks, { silent: false }).catch(() =>
        toast.error("云盘歌曲自动刮削失败，可在歌曲菜单中重试"),
      );
      toast.success(count ? `已向音乐云盘歌单添加 ${count} 首歌曲` : "所选歌曲均已导入");
      close();
    },
  });
  return { query, action, songs, configured: !!cookie };
}
