import type { AudioQualityTier, Track } from "@/lib/db/db";

const TIER_RANK: Record<AudioQualityTier, number> = {
  "hi-res": 4,
  lossless: 3,
  hq: 2,
  standard: 1,
};

const UNKNOWN_ALBUM_LABELS = new Set(["", "未知专辑", "unknown album", "unknown"]);

function normalizeText(value?: string): string {
  if (!value) return "";
  return value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeAlbum(value?: string): string {
  const normalized = normalizeText(value);
  return UNKNOWN_ALBUM_LABELS.has(normalized) ? "" : normalized;
}

function normalizeArtistsKey(artists: string[]): string {
  return artists
    .map((artist) => normalizeText(artist))
    .filter(Boolean)
    .sort()
    .join("\u001f");
}

export function getNeteaseMatchId(track: Track): string | null {
  if (track.source === "netease") return track.sourceId;
  if (track.onlineMatch?.provider === "netease" && track.onlineMatch.providerId) {
    return track.onlineMatch.providerId;
  }
  return null;
}

export function createImportMatcher(localTracks: Track[]) {
  const byId = new Map<string, Track>();
  const byTitle = new Map<string, Track[]>();
  for (const track of localTracks) {
    if (track.source !== "local") continue;
    const id = getNeteaseMatchId(track);
    if (id) {
      const previous = byId.get(id);
      if (!previous || compareTrackQuality(track, previous) < 0) byId.set(id, track);
      continue;
    }
    const title = normalizeText(track.title);
    const group = byTitle.get(title) ?? [];
    group.push(track);
    byTitle.set(title, group);
  }
  return (online: Track) => {
    const exact = byId.get(online.sourceId);
    if (exact) return exact;
    const candidates = byTitle.get(normalizeText(online.title));
    if (!candidates || !normalizeArtistsKey(online.artists)) return online;
    const matches = candidates.filter((local) => {
      if (!areSameSong(local, online)) return false;
      if (local.durationSec > 0 && online.durationSec > 0)
        return Math.abs(local.durationSec - online.durationSec) <= 3;
      return !!normalizeAlbum(local.album) && !!normalizeAlbum(online.album);
    });
    return matches.sort(compareTrackQuality)[0] ?? online;
  };
}

/**
 * Compares two tracks by audio quality descending (higher quality sorts first).
 */
export function compareTrackQuality(a: Track, b: Track): number {
  const qa = a.audioQuality;
  const qb = b.audioQuality;

  const tierDiff = (qb ? TIER_RANK[qb.tier] : 0) - (qa ? TIER_RANK[qa.tier] : 0);
  if (tierDiff !== 0) return tierDiff;

  const losslessDiff = Number(Boolean(qb?.lossless)) - Number(Boolean(qa?.lossless));
  if (losslessDiff !== 0) return losslessDiff;

  const bitDepthDiff = (qb?.bitDepth ?? 0) - (qa?.bitDepth ?? 0);
  if (bitDepthDiff !== 0) return bitDepthDiff;

  const sampleRateDiff = (qb?.sampleRate ?? 0) - (qa?.sampleRate ?? 0);
  if (sampleRateDiff !== 0) return sampleRateDiff;

  const bitrateDiff = (qb?.bitrateKbps ?? 0) - (qa?.bitrateKbps ?? 0);
  if (bitrateDiff !== 0) return bitrateDiff;

  const sizeDiff = (qb?.fileSize ?? 0) - (qa?.fileSize ?? 0);
  if (sizeDiff !== 0) return sizeDiff;

  return b.addedAt - a.addedAt;
}

/**
 * Determines whether two local tracks represent different quality versions of the same song.
 */
export function areSameSong(a: Track, b: Track): boolean {
  if (a.id === b.id) return true;

  const matchA = getNeteaseMatchId(a);
  const matchB = getNeteaseMatchId(b);
  if (matchA && matchB) {
    return matchA === matchB;
  }

  const titleA = normalizeText(a.title);
  const titleB = normalizeText(b.title);
  if (!titleA || titleA !== titleB) return false;

  const artistsA = normalizeArtistsKey(a.artists);
  const artistsB = normalizeArtistsKey(b.artists);
  if (artistsA !== artistsB) return false;

  const albumA = normalizeAlbum(a.album);
  const albumB = normalizeAlbum(b.album);
  if (albumA && albumB) {
    return albumA === albumB;
  }

  // When album metadata is missing on either copy, require closely matching duration.
  if (a.durationSec > 0 && b.durationSec > 0) {
    return Math.abs(a.durationSec - b.durationSec) <= 3;
  }

  return albumA === albumB;
}

/**
 * Groups duplicate local copies (e.g., FLAC + MP3 of the same track) into a single
 * representative entry picking the highest audio quality variant.
 */
export function mergeLocalTrackVariants(tracks: Track[]): Track[] {
  const groups: Track[][] = [];

  for (const track of tracks) {
    if (track.source !== "local") {
      groups.push([track]);
      continue;
    }

    const existing = groups.find(
      (group) => group[0]?.source === "local" && group.some((item) => areSameSong(item, track)),
    );
    if (existing) {
      existing.push(track);
    } else {
      groups.push([track]);
    }
  }

  return groups.map((group) => {
    if (group.length === 1) return group[0];

    const sorted = [...group].sort(compareTrackQuality);
    const best = sorted[0];
    const liked = group.some((item) => item.liked);
    const onlineMatch = best.onlineMatch ?? sorted.find((item) => item.onlineMatch)?.onlineMatch;
    const latestAddedAt = group.reduce((max, item) => Math.max(max, item.addedAt), best.addedAt);

    return {
      ...best,
      liked,
      onlineMatch,
      addedAt: latestAddedAt,
    };
  });
}

/**
 * Finds all local quality variants matching the given track (local or online),
 * ordered from highest to lowest audio quality.
 */
export function findLocalVariantsForTrack(target: Track, allLocalTracks: Track[]): Track[] {
  const localOnly = allLocalTracks.filter((item) => item.source === "local");
  const matches = localOnly.filter((candidate) => areSameSong(target, candidate));

  if (target.source === "local" && !matches.some((item) => item.id === target.id)) {
    matches.push(target);
  }

  return matches.sort(compareTrackQuality);
}

// Resolve at read time so removing a downloaded file restores its online entry.
export function resolvePlaylistTracks(stored: Track[], local: Track[]) {
  const match = createImportMatcher(local);
  const storedIds = new Map<string, string>();
  const occupied = new Set(stored.map((track) => track.id));
  const tracks = stored.map((track) => {
    if (track.source !== "netease") return track;
    const candidate = match(track);
    if (occupied.has(candidate.id)) return track;
    occupied.add(candidate.id);
    storedIds.set(candidate.id, track.id);
    return candidate;
  });
  return { tracks, storedIds };
}
