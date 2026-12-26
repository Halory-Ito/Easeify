import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { getMusicCloudFn } from "@/server/netease";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { getEaseifyDb } from "@/lib/db/db";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import { appendImportedTracks } from "./append-imported-tracks";

export function useMusicCloud(enabled: boolean, close: () => void) {
  const { cookie, ready, sessionId } = useNeteaseSession();
  const query = useInfiniteQuery({
    queryKey: ["netease", "music-cloud", sessionId],
    enabled: enabled && ready && !!cookie,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await getMusicCloudFn({ data: { cookie, offset: pageParam } });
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
        const count = await appendImportedTracks(db, id, tracks, now);
        if (count) await db.playlists.update(id, { updatedAt: now });
        return count;
      });
    },
    onSuccess(count) {
      toast.success(count ? `已向音乐云盘歌单添加 ${count} 首歌曲` : "所选歌曲均已导入");
      close();
    },
  });
  return { query, action, songs, configured: !!cookie };
}
