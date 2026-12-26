import type { PlayHistoryItem } from "@/lib/db/db";

export function summarizeHistory(entries: readonly PlayHistoryItem[]) {
  const tracks = new Set<string>();
  let seconds = 0;
  let timed = 0;
  for (const entry of entries) {
    tracks.add(entry.trackId);
    if (entry.listenedSec !== undefined) {
      seconds += entry.listenedSec;
      timed++;
    }
  }
  return { plays: entries.length, unique: tracks.size, seconds, timed };
}

export function hourlyPlays(entries: readonly PlayHistoryItem[]) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, plays: 0 }));
  for (const entry of entries) {
    const bucket = hours[new Date(entry.playedAt).getHours()];
    if (bucket) bucket.plays++;
  }
  return { hours };
}
