import type { PlaylistTrack } from "@/lib/db/db";

export const albumDragType = "application/x-easeify-netease-album";

export function albumLinks(
  playlistId: string,
  ids: string[],
  existing: PlaylistTrack[],
  addedAt: number,
) {
  const seen = new Set(existing.map((link) => link.trackId));
  let position = existing.reduce((max, link) => Math.max(max, link.position), -1) + 1;
  return [...new Set(ids)]
    .filter((id) => !seen.has(id))
    .map((trackId) => ({
      playlistId,
      trackId,
      position: position++,
      addedAt,
    }));
}
