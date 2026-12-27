import type { Track } from "@/lib/db/db";

export type LikedSourceFilter = "all" | "local" | "online";

export interface LikedArtistChip {
  name: string;
  count: number;
}

export interface LikedSummary {
  total: number;
  localCount: number;
  onlineCount: number;
  artistCount: number;
  totalDurationSec: number;
}

export function computeLikedSummary(tracks: readonly Track[]): LikedSummary {
  let localCount = 0;
  let onlineCount = 0;
  let totalDurationSec = 0;
  const artists = new Set<string>();

  for (const track of tracks) {
    if (track.source === "local") localCount += 1;
    else onlineCount += 1;
    if (track.durationSec > 0) totalDurationSec += track.durationSec;
    for (const artist of track.artists) {
      const normalized = artist.trim();
      if (normalized) artists.add(normalized.toLowerCase());
    }
  }

  return {
    total: tracks.length,
    localCount,
    onlineCount,
    artistCount: artists.size,
    totalDurationSec,
  };
}

export function getTopLikedArtists(tracks: readonly Track[], limit = 6): LikedArtistChip[] {
  const counts = new Map<string, { name: string; count: number }>();

  for (const track of tracks) {
    const seenInTrack = new Set<string>();
    for (const raw of track.artists) {
      const name = raw.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seenInTrack.has(key)) continue;
      seenInTrack.add(key);

      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { name, count: 1 });
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"))
    .slice(0, limit);
}

export function filterLikedTracks(
  tracks: readonly Track[],
  options: {
    source: LikedSourceFilter;
    artist: string | null;
    keyword: string;
  },
): Track[] {
  const query = options.keyword.trim().toLowerCase();
  const targetArtist = options.artist?.trim().toLowerCase() ?? null;

  return tracks.filter((track) => {
    if (options.source === "local" && track.source !== "local") return false;
    if (options.source === "online" && track.source === "local") return false;

    if (
      targetArtist &&
      !track.artists.some((artist) => artist.trim().toLowerCase() === targetArtist)
    ) {
      return false;
    }

    if (query) {
      const haystack = `${track.title} ${track.artists.join(" ")} ${track.album}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}
