import type { Track } from "@/lib/db/db";

export interface ArtistSummary {
  name: string;
  trackCount: number;
  albumCount: number;
  coverTrackId?: string;
  coverUrl?: string;
  totalDurationSec: number;
}

export interface AlbumSummary {
  name: string;
  artists: string[];
  trackCount: number;
  coverTrackId?: string;
  coverUrl?: string;
  totalDurationSec: number;
}

export interface ArtistDetail {
  name: string;
  tracks: Track[];
  albums: AlbumSummary[];
  coverTrackId?: string;
  coverUrl?: string;
  totalDurationSec: number;
}

export interface AlbumDetail {
  name: string;
  artists: string[];
  tracks: Track[];
  coverTrackId?: string;
  coverUrl?: string;
  totalDurationSec: number;
}

function pickCoverSource(tracks: Track[]): { coverTrackId?: string; coverUrl?: string } {
  const withCover = tracks.find((track) => track.hasCover || track.coverUrl);
  const chosen = withCover ?? tracks[0];
  if (!chosen) return {};
  return {
    coverTrackId: chosen.id,
    coverUrl: chosen.coverUrl,
  };
}

function sumDuration(tracks: Track[]): number {
  return tracks.reduce(
    (sum, track) => sum + (Number.isFinite(track.durationSec) ? track.durationSec : 0),
    0,
  );
}

function collectUniqueArtists(tracks: Track[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const track of tracks) {
    for (const raw of track.artists) {
      const name = raw.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      result.push(name);
    }
  }
  return result;
}

/**
 * Aggregates all unique artists from a list of tracks, sorted by track count descending.
 */
export function aggregateArtists(tracks: Track[]): ArtistSummary[] {
  const tracksByArtist = new Map<string, Track[]>();

  for (const track of tracks) {
    const names = track.artists.map((a) => a.trim()).filter(Boolean);
    const uniqueNames = new Set(names.length > 0 ? names : ["未知艺术家"]);
    for (const name of uniqueNames) {
      const list = tracksByArtist.get(name) ?? [];
      list.push(track);
      tracksByArtist.set(name, list);
    }
  }

  const summaries: ArtistSummary[] = [];
  for (const [name, artistTracks] of tracksByArtist) {
    const albums = new Set(
      artistTracks.map((t) => t.album.trim()).filter((album) => album.length > 0),
    );
    const cover = pickCoverSource(artistTracks);
    summaries.push({
      name,
      trackCount: artistTracks.length,
      albumCount: albums.size,
      coverTrackId: cover.coverTrackId,
      coverUrl: cover.coverUrl,
      totalDurationSec: sumDuration(artistTracks),
    });
  }

  return summaries.sort((a, b) => {
    if (b.trackCount !== a.trackCount) return b.trackCount - a.trackCount;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

/**
 * Aggregates all unique albums from a list of tracks, sorted by track count descending.
 */
export function aggregateAlbums(tracks: Track[]): AlbumSummary[] {
  const tracksByAlbum = new Map<string, Track[]>();

  for (const track of tracks) {
    const albumName = track.album.trim() || "未知专辑";
    const list = tracksByAlbum.get(albumName) ?? [];
    list.push(track);
    tracksByAlbum.set(albumName, list);
  }

  const summaries: AlbumSummary[] = [];
  for (const [name, albumTracks] of tracksByAlbum) {
    const cover = pickCoverSource(albumTracks);
    summaries.push({
      name,
      artists: collectUniqueArtists(albumTracks),
      trackCount: albumTracks.length,
      coverTrackId: cover.coverTrackId,
      coverUrl: cover.coverUrl,
      totalDurationSec: sumDuration(albumTracks),
    });
  }

  return summaries.sort((a, b) => {
    if (b.trackCount !== a.trackCount) return b.trackCount - a.trackCount;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

/**
 * Builds detailed artist view data (tracks + albums) for a specific artist name.
 */
export function buildArtistDetail(tracks: Track[], artistName: string): ArtistDetail | null {
  const target = artistName.trim();
  if (!target) return null;

  const matched = tracks.filter((track) => {
    const names = track.artists.map((a) => a.trim()).filter(Boolean);
    const effective = names.length > 0 ? names : ["未知艺术家"];
    return effective.includes(target);
  });

  if (matched.length === 0) return null;

  const sortedTracks = [...matched].sort((a, b) => b.addedAt - a.addedAt);
  const albums = aggregateAlbums(sortedTracks);
  const cover = pickCoverSource(sortedTracks);

  return {
    name: target,
    tracks: sortedTracks,
    albums,
    coverTrackId: cover.coverTrackId,
    coverUrl: cover.coverUrl,
    totalDurationSec: sumDuration(sortedTracks),
  };
}

/**
 * Builds detailed album view data for an album name, optionally scoped by artist name
 * when disambiguating same-named albums.
 */
export function buildAlbumDetail(
  tracks: Track[],
  albumName: string,
  artistFilter?: string,
): AlbumDetail | null {
  const targetAlbum = albumName.trim();
  if (!targetAlbum) return null;

  const albumMatched = tracks.filter((track) => (track.album.trim() || "未知专辑") === targetAlbum);
  if (albumMatched.length === 0) return null;

  const normalizedArtist = artistFilter?.trim();
  const scoped = normalizedArtist
    ? albumMatched.filter((track) =>
        track.artists.some((artist) => artist.trim() === normalizedArtist),
      )
    : albumMatched;

  const finalTracks = (scoped.length > 0 ? scoped : albumMatched).sort((a, b) =>
    a.title.localeCompare(b.title, "zh-CN"),
  );
  const cover = pickCoverSource(finalTracks);

  return {
    name: targetAlbum,
    artists: collectUniqueArtists(finalTracks),
    tracks: finalTracks,
    coverTrackId: cover.coverTrackId,
    coverUrl: cover.coverUrl,
    totalDurationSec: sumDuration(finalTracks),
  };
}

export function formatTotalDuration(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return "0 分钟";
  const rounded = Math.floor(totalSec);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours} 小时 ${minutes} 分钟` : `${hours} 小时`;
  }
  if (minutes > 0) {
    return `${minutes} 分 ${seconds} 秒`;
  }
  return `${seconds} 秒`;
}
