import { buildAlbumProfileKey, type Track } from "@/lib/db/db";

const UNKNOWN_ARTIST_LABELS = new Set(["未知艺术家", "unknown artist", "unknown"]);
const UNKNOWN_ALBUM_LABELS = new Set(["未知专辑", "unknown album", "unknown"]);

export interface AlbumScrapeTarget {
  key: string;
  albumName: string;
  artist?: string;
}

export interface AutoScrapePlan {
  tracks: Track[];
  artists: string[];
  albums: AlbumScrapeTarget[];
}

function isMeaningfulLabel(value: string, ignored: Set<string>): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !ignored.has(trimmed.toLowerCase());
}

/**
 * Computes deduplicated track, artist, and album targets that need automatic scraping
 * from a batch of newly scanned tracks.
 */
export function planAutoScrapeTargets(
  addedTracks: Track[],
  existingArtistNames: ReadonlySet<string>,
  existingAlbumKeys: ReadonlySet<string>,
): AutoScrapePlan {
  const tracks: Track[] = [];
  const seenTrackIds = new Set<string>();

  const artists: string[] = [];
  const seenArtists = new Set<string>();

  const albums: AlbumScrapeTarget[] = [];
  const seenAlbumKeys = new Set<string>();

  for (const track of addedTracks) {
    // Link newly imported files even when they already include artwork and lyrics.
    const needsCover = !track.hasCover && !track.coverUrl;
    const needsLyrics = !track.hasLyrics;
    if ((!track.onlineMatch || needsCover || needsLyrics) && !seenTrackIds.has(track.id)) {
      seenTrackIds.add(track.id);
      tracks.push(track);
    }

    // Collect unique meaningful artists that do not have cached profiles yet
    let primaryArtist: string | undefined;
    for (const rawArtist of track.artists) {
      const normalized = rawArtist.trim();
      if (!isMeaningfulLabel(normalized, UNKNOWN_ARTIST_LABELS)) continue;
      if (!primaryArtist) {
        primaryArtist = normalized;
      }
      const lower = normalized.toLowerCase();
      if (seenArtists.has(lower) || existingArtistNames.has(normalized)) continue;
      seenArtists.add(lower);
      artists.push(normalized);
    }

    // Collect unique meaningful albums that do not have cached profiles yet
    const albumName = track.album.trim();
    if (!isMeaningfulLabel(albumName, UNKNOWN_ALBUM_LABELS)) continue;

    const scopedKey = buildAlbumProfileKey(albumName, primaryArtist);
    const fallbackKey = buildAlbumProfileKey(albumName);
    if (
      seenAlbumKeys.has(scopedKey) ||
      existingAlbumKeys.has(scopedKey) ||
      existingAlbumKeys.has(fallbackKey)
    ) {
      continue;
    }

    seenAlbumKeys.add(scopedKey);
    albums.push({
      key: scopedKey,
      albumName,
      artist: primaryArtist,
    });
  }

  return { tracks, artists, albums };
}
