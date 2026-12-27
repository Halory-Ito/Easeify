import { useQuery, useQueryClient } from "@tanstack/react-query";

import { getEaseifyDb, type Track } from "@/lib/db/db";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { neteaseKeys, lyricsOptions } from "../queries/netease-queries";
import { useNeteaseSession } from "./use-home-recommendations";

/**
 * Automatically fetches and caches lyrics in Dexie for online NetEase tracks
 * when the lyrics panel is visible.
 */
export function useOnlineLyricsSync(track: Track | null, enabled: boolean) {
  const session = useNeteaseSession();
  const client = useQueryClient();
  const trackId = track?.source === "netease" ? track.id : undefined;
  const sourceId = track?.source === "netease" ? track.sourceId : undefined;

  return useQuery({
    queryKey: [...neteaseKeys.all, "lyrics", sourceId ?? "", session.sessionId],
    enabled: Boolean(session.ready && enabled && trackId && sourceId),
    queryFn: async () => {
      if (!trackId || !sourceId) return null;
      const db = getEaseifyDb();
      const cached = await db?.lyrics.get(trackId);
      if (cached?.lrc) return cached;

      const fetched = await client.fetchQuery(lyricsOptions(sourceId, session));
      const record = {
        trackId,
        lrc: fetched.lrc,
        tlyric: fetched.tlyric,
        romalrc: fetched.romalrc,
        yrc: fetched.yrc,
        updatedAt: Date.now(),
      };
      if (db)
        return db.transaction("rw", db.lyrics, async () => {
          // Do not overwrite lyrics scraped while the online request was in flight.
          const latest = await db.lyrics.get(trackId);
          if (latest?.lrc) return latest;
          await db.lyrics.put(record);
          return record;
        });
      return record;
    },
    ...getFreshnessPolicy("STATIC"),
    retry: false,
  });
}
