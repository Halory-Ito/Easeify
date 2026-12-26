import type { PlayHistoryItem, Track } from "@/lib/db/db";
import { hourlyPlays, summarizeHistory } from "./history-summary";
import type { calendarDays } from "./history-calendar";

export function longestStreak(days: ReturnType<typeof calendarDays>) {
  let streak = 0;
  let longest = 0;
  for (const day of days) {
    streak = day.count ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  return longest;
}

export function monthlyListening(
  entries: PlayHistoryItem[],
  tracks: ReadonlyMap<string, Pick<Track, "title" | "artists" | "coverUrl">>,
) {
  const songs = new Map<string, number>();
  const artists = new Map<string, number>();
  for (const entry of entries) {
    songs.set(entry.trackId, (songs.get(entry.trackId) ?? 0) + 1);
  }
  const popular = Array.from(songs, ([id, count]) => {
    const track = tracks.get(id);
    const names = new Set(track?.artists.map((name) => name.trim()).filter(Boolean));
    for (const name of names) artists.set(name, (artists.get(name) ?? 0) + count);
    return { id, count, track };
  })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const favorites = Array.from(artists, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  return {
    ...summarizeHistory(entries),
    ...hourlyPlays(entries),
    popular,
    favorites,
    artistCount: artists.size,
  };
}

export function listeningDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return Math.floor(minutes / 60) + " 小时 " + (minutes % 60) + " 分";
  return minutes ? minutes + " 分 " + (seconds % 60) + " 秒" : seconds + " 秒";
}
