import { getEaseifyDb } from "@/lib/db/db";
import type { QueryClient } from "@tanstack/react-query";
import { albumOptions } from "@/features/netease/queries/netease-queries";
import {
  getActiveNeteaseCookie,
  readScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import { getNeteaseSession, musicCookie } from "@/features/netease/hooks/use-home-recommendations";
import { appendImportedTracks } from "./append-imported-tracks";

export async function importOnlineAlbum(
  client: QueryClient,
  albumId: string,
  playlistId?: string,
  folderId?: string,
) {
  if (!/^[1-9]\d{0,18}$/.test(albumId)) throw new Error();
  const db = getEaseifyDb();
  if (!db) throw new Error();
  const { cookie, id: sessionId } = getNeteaseSession(
    musicCookie(getActiveNeteaseCookie(readScraperSettings())),
  );
  const { album, tracks } = await client.fetchQuery(albumOptions(albumId, { cookie, sessionId }));
  if (!album || album.id !== albumId || !tracks.length) throw new Error();
  const id = playlistId ?? "local-" + crypto.randomUUID();
  const now = Date.now();
  return db.transaction(
    "rw",
    [db.playlists, db.playlistFolders, db.tracks, db.playlistTracks],
    async () => {
      const target = playlistId ? await db.playlists.get(playlistId) : undefined;
      if (playlistId && !target) throw new Error();
      if (!target) {
        if (folderId && !(await db.playlistFolders.get(folderId))) throw new Error();
        await db.playlists.add({
          id,
          name: album.name,
          folderId,
          coverUrl: album.coverUrl,
          source: "local",
          createdAt: now,
          updatedAt: now,
        });
      }
      const count = await appendImportedTracks(db, id, tracks, now);
      if (!count) return "歌单已包含这张专辑的所有歌曲";
      await db.playlists.update(id, { updatedAt: now });
      return target
        ? `已将 ${count} 首歌曲加入「${target.name}」`
        : `已创建歌单「${album.name}」，共 ${count} 首`;
    },
  );
}
