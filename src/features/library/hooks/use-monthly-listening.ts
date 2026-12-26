import { useLiveQuery } from "dexie-react-hooks";
import { getEaseifyDb, type Track } from "@/lib/db/db";
import { monthStart } from "../utils/history-calendar";
import { monthlyListening } from "../utils/monthly-listening";

export function useMonthlyListening(month: number) {
  return useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return null;
    const entries = await db.playHistory
      .where("playedAt")
      .between(month, monthStart(new Date(month), 1), true, false)
      .reverse()
      .toArray();
    const tracks = new Map<string, Track>();
    const ids = new Set<string>();
    for (const entry of entries) {
      ids.add(entry.trackId);
      if (entry.onlineTrack && !tracks.has(entry.trackId))
        tracks.set(entry.trackId, entry.onlineTrack);
    }
    const records = await db.tracks.bulkGet([...ids]);
    for (const track of records) if (track) tracks.set(track.id, track);
    return monthlyListening(entries, tracks);
  }, [month]);
}
