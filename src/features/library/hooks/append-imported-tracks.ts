import type { EaseifyDB } from "@/lib/db/db";
import type { NeteaseTrackDTO } from "@/lib/netease";
import { toNeteaseTrack } from "@/features/netease/utils/online-track";
import {
  createImportMatcher,
  getNeteaseMatchId,
} from "@/features/local-music/utils/track-variants";
import { albumLinks } from "../utils/album-drop";

async function storeMissingOnlineTracks(
  db: EaseifyDB,
  trackMap: Map<string, ReturnType<typeof toNeteaseTrack>>,
  trackIds: string[],
) {
  const online = trackIds.flatMap((trackId) => {
    const track = trackMap.get(trackId);
    return track?.source === "netease" ? [track] : [];
  });
  if (!online.length) return;
  const stored = await db.tracks.bulkGet(online.map((track) => track.id));
  const missing = online.filter((_, index) => !stored[index]);
  if (missing.length) await db.tracks.bulkAdd(missing);
}

// Called inside the playlist transaction so a concurrent scan cannot remove a match.
export async function appendImportedTracks(
  db: EaseifyDB,
  id: string,
  songs: NeteaseTrackDTO[],
  now: number,
) {
  return (await appendImportedTrackIds(db, id, songs, now)).length;
}
export async function appendImportedTrackIds(
  db: EaseifyDB,
  id: string,
  songs: NeteaseTrackDTO[],
  now: number,
) {
  const match = createImportMatcher(await db.tracks.where("source").equals("local").toArray());
  const existing = await db.playlistTracks.where("playlistId").equals(id).toArray();
  const members = await db.tracks.bulkGet(existing.map((link) => link.trackId));
  const known = new Set(members.map((track) => track && getNeteaseMatchId(track)));
  const tracks = songs
    .filter((song) => !known.has(song.id))
    .map((song) => match(toNeteaseTrack(song)));
  const items = new Map(tracks.map((track) => [track.id, track]));
  const links = albumLinks(id, [...items.keys()], existing, now);
  if (!links.length) return [];
  await storeMissingOnlineTracks(
    db,
    items,
    links.map((link) => link.trackId),
  );
  await db.playlistTracks.bulkAdd(links);
  return links.map((link) => link.trackId);
}

/**
 * Replaces all track links of a dynamic playlist in place while preferring matched local tracks.
 * Must be called inside a Dexie rw transaction covering `tracks` and `playlistTracks`.
 */
export async function replacePlaylistTracks(
  db: EaseifyDB,
  id: string,
  songs: NeteaseTrackDTO[],
  now: number,
) {
  const match = createImportMatcher(await db.tracks.where("source").equals("local").toArray());
  const seenSongIds = new Set<string>();
  const uniqueTracks = new Map<string, ReturnType<typeof toNeteaseTrack>>();

  for (const song of songs) {
    if (seenSongIds.has(song.id)) continue;
    seenSongIds.add(song.id);
    const resolved = match(toNeteaseTrack(song));
    if (!uniqueTracks.has(resolved.id)) {
      uniqueTracks.set(resolved.id, resolved);
    }
  }

  const orderedIds = [...uniqueTracks.keys()];
  await storeMissingOnlineTracks(db, uniqueTracks, orderedIds);
  await db.playlistTracks.where("playlistId").equals(id).delete();
  if (!orderedIds.length) return 0;

  await db.playlistTracks.bulkAdd(
    orderedIds.map((trackId, position) => ({
      playlistId: id,
      trackId,
      position,
      addedAt: now,
    })),
  );
  return orderedIds.length;
}
