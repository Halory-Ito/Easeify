import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getEaseifyDb } from "@/lib/db/db";
import { neteasePlaylistQueryOptions } from "@/features/netease/queries/netease-queries";
import { appendImportedTracks } from "./append-imported-tracks";
import { getNeteaseSession, musicCookie } from "@/features/netease/hooks/use-home-recommendations";
import { useScraperSettings } from "@/features/scraper/hooks/use-scraper-settings";
import { playlistIdFromInput } from "../utils/playlist-id";

async function importPlaylist(client: QueryClient, input: string, cookie: string) {
  const sourceId = playlistIdFromInput(input);
  if (!sourceId) throw new Error("请输入网易云歌单的完整链接或数字 ID");
  const db = getEaseifyDb();
  if (!db) throw new Error("本地音乐库不可用");
  if (await db.playlists.where("sourceId").equals(sourceId).first()) return null;
  const list = await client
    .fetchQuery(
      neteasePlaylistQueryOptions(sourceId, { cookie, sessionId: getNeteaseSession(cookie).id }),
    )
    .catch(() => null);
  if (!list) throw new Error("无法读取完整歌单，请检查链接、网络和账号访问权限");
  if (!list.tracks.length) throw new Error("歌单中暂无歌曲");
  const id = "local-" + crypto.randomUUID();
  const now = Date.now();
  const count = await db.transaction(
    "rw",
    [db.playlists, db.tracks, db.playlistTracks],
    async () => {
      if (await db.playlists.where("sourceId").equals(sourceId).first()) return null;
      await db.playlists.add({
        id,
        source: "local",
        sourceId,
        name: list.name,
        description: list.description,
        coverUrl: list.coverUrl,
        createdAt: now,
        updatedAt: now,
      });
      return appendImportedTracks(db, id, list.tracks, now);
    },
  );
  return count === null ? null : { name: list.name, count };
}

export function useImportPlaylist(close: () => void, retainFailed: (ids: string[]) => void) {
  const { settings } = useScraperSettings();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (inputs: string[]) => {
      const cookie = musicCookie(settings.neteaseCookie);
      if (inputs.length === 1) {
        const list = await importPlaylist(client, inputs[0], cookie);
        if (!list) return "该歌单已导入";
        return "已导入「" + list.name + "」共 " + list.count + " 首歌曲";
      }
      const failed: string[] = [];
      let imported = 0;
      for (const input of new Set(inputs)) {
        try {
          if (await importPlaylist(client, input, cookie)) imported++;
        } catch {
          failed.push(input);
        }
      }
      if (failed.length) {
        retainFailed(failed);
        throw new Error(
          `已导入 ${imported} 个歌单，${failed.length} 个失败。已保留失败项，可重试。`,
        );
      }
      return (
        `已导入 ${imported} 个歌单` +
        (imported < inputs.length ? `，跳过 ${inputs.length - imported} 个重复歌单` : "")
      );
    },
    retry: false,
    onSuccess(message) {
      toast.success(message);
      close();
    },
  });
}
