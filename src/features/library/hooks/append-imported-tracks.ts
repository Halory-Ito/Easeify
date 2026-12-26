import type { EaseifyDB } from "@/lib/db/db";
import type { NeteaseTrackDTO } from "@/lib/netease";
import { toNeteaseTrack } from "@/features/netease/utils/online-track";
import {
  createImportMatcher,
  getNeteaseMatchId,
} from "@/features/local-music/utils/track-variants";
import { albumLinks } from "../utils/album-drop";

// Called inside the playlist transaction so a concurrent scan cannot remove a match.
export async function appendImportedTracks(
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
  if (!links.length) return 0;
  const online = links.flatMap((link) => {
    const track = items.get(link.trackId);
    return track?.source === "netease" ? [track] : [];
  });
  const stored = await db.tracks.bulkGet(online.map((track) => track.id));
  const missing = online.filter((_, index) => !stored[index]);
  if (missing.length) await db.tracks.bulkAdd(missing);
  await db.playlistTracks.bulkAdd(links);
  return links.length;
}
