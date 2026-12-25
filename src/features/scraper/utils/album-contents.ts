import type { Track } from "@/lib/db/db";
import { normalizeMatchText } from "@/lib/scraper/matcher";
import type { AlbumSong } from "@/lib/scraper/types";

export function albumContents(songs: AlbumSong[], tracks: Track[]) {
  const remaining = new Set(tracks.filter((t) => t.source === "local" && !t.onlineMatch));
  const ids = new Set(
    tracks.filter((t) => t.source === "local").map((t) => t.onlineMatch?.providerId),
  );
  return songs.map((song) => {
    if (ids.delete(song.providerId)) return { ...song, missing: false };
    const match = [...remaining].find(
      (t) =>
        normalizeMatchText(t.title) === normalizeMatchText(song.title) &&
        (!t.durationSec || !song.durationSec || Math.abs(t.durationSec - song.durationSec) <= 3) &&
        (!song.artists.length ||
          !t.artists.length ||
          song.artists.some((a) =>
            t.artists.some((b) => normalizeMatchText(a) === normalizeMatchText(b)),
          )),
    );
    if (match) remaining.delete(match);
    return { ...song, missing: !match };
  });
}
