import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getEaseifyDb } from "@/lib/db/db";
import {
  homeRecommendationsQueryOptions,
  neteasePlaylistQueryOptions,
} from "@/features/netease/queries/netease-queries";
import { appendImportedTracks } from "./append-imported-tracks";
import { getNeteaseSession, musicCookie } from "@/features/netease/hooks/use-home-recommendations";
import {
  getActiveNeteaseCookie,
  useScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import {
  getDynamicPlaylistKind,
  getNeteaseRefreshCycleKey,
  PRIVATE_RADAR_DEFAULT_NAME,
} from "../utils/daily-sync";
import { DAILY_RECOMMEND_SOURCE, parseImportPlaylistTarget } from "../utils/playlist-id";
import { syncDynamicPlaylist } from "./use-daily-playlist-sync";

async function importDailyRecommendations(client: QueryClient, cookie: string) {
  if (!cookie) {
    throw new Error("导入每日推荐需先在设置中配置并启用网易云 MUSIC_U Cookie");
  }
  const db = getEaseifyDb();
  if (!db) throw new Error("本地音乐库不可用");

  const existing = await db.playlists.where("sourceId").equals(DAILY_RECOMMEND_SOURCE).first();
  if (existing) {
    const synced = await syncDynamicPlaylist(db, client, existing, cookie, { force: true });
    return { name: existing.name, count: synced.count, refreshed: true };
  }

  const now = Date.now();
  const cycleKey = getNeteaseRefreshCycleKey(now);
  const result = await client
    .fetchQuery(
      homeRecommendationsQueryOptions({ cookie, sessionId: getNeteaseSession(cookie).id }),
    )
    .catch(() => {
      throw new Error("无法读取每日推荐，请检查网络后重试");
    });

  if (result === null) {
    throw new Error("网易云登录已失效，请重新配置 MUSIC_U Cookie");
  }
  if (!result.daily) {
    throw new Error("无法读取每日推荐，请稍后重试");
  }
  if (!result.daily.length) {
    throw new Error("今日暂无每日推荐歌曲");
  }

  const name = "每日推荐";
  const description = `网易云音乐每日推荐（更新于 ${cycleKey}）`;
  const coverUrl = result.daily[0]?.coverUrl;
  const id = "local-" + crypto.randomUUID();
  const count = await db.transaction(
    "rw",
    [db.playlists, db.tracks, db.playlistTracks, db.dailyRecommendationHistory],
    async () => {
      if (await db.playlists.where("sourceId").equals(DAILY_RECOMMEND_SOURCE).first()) return null;
      await db.dailyRecommendationHistory.put({
        dateKey: cycleKey,
        tracks: result.daily!,
        syncedAt: now,
      });
      await db.playlists.add({
        id,
        source: "local",
        sourceId: DAILY_RECOMMEND_SOURCE,
        lastSyncedCycle: cycleKey,
        name,
        description,
        coverUrl,
        createdAt: now,
        updatedAt: now,
      });
      return appendImportedTracks(db, id, result.daily!, now);
    },
  );
  return count === null ? null : { name, count, refreshed: false };
}

async function importPlaylist(client: QueryClient, input: string, cookie: string) {
  const target = parseImportPlaylistTarget(input);
  if (!target) throw new Error("请输入网易云歌单链接、每日推荐链接或数字 ID");
  if (target.kind === "daily") {
    return importDailyRecommendations(client, cookie);
  }

  const sourceId = target.playlistId;
  const db = getEaseifyDb();
  if (!db) throw new Error("本地音乐库不可用");
  if (await db.playlists.where("sourceId").equals(sourceId).first()) return null;
  const session = { cookie, sessionId: getNeteaseSession(cookie).id };
  const dynamicKind = getDynamicPlaylistKind(sourceId);
  let list = await client
    .fetchQuery(neteasePlaylistQueryOptions(sourceId, session))
    .catch(() => null);
  if (!list && dynamicKind === "radar" && cookie) {
    const recommendations = await client
      .fetchQuery(homeRecommendationsQueryOptions(session))
      .catch(() => null);
    if (recommendations?.radar?.length) {
      list = {
        id: sourceId,
        name: PRIVATE_RADAR_DEFAULT_NAME,
        description: "反复聆听你最爱的歌，红心越多，推荐越准~",
        coverUrl: recommendations.radar[0]?.coverUrl,
        tracks: recommendations.radar,
      };
    }
  }
  if (!list) throw new Error("无法读取完整歌单，请检查链接、网络和账号访问权限");
  if (!list.tracks.length) throw new Error("歌单中暂无歌曲");
  const id = "local-" + crypto.randomUUID();
  const now = Date.now();
  const lastSyncedCycle = dynamicKind ? getNeteaseRefreshCycleKey(now) : undefined;
  const name = dynamicKind === "radar" ? PRIVATE_RADAR_DEFAULT_NAME : list.name;
  const count = await db.transaction(
    "rw",
    [db.playlists, db.tracks, db.playlistTracks],
    async () => {
      if (await db.playlists.where("sourceId").equals(sourceId).first()) return null;
      await db.playlists.add({
        id,
        source: "local",
        sourceId,
        lastSyncedCycle,
        name,
        description: list.description,
        coverUrl: list.coverUrl,
        createdAt: now,
        updatedAt: now,
      });
      return appendImportedTracks(db, id, list.tracks, now);
    },
  );
  return count === null ? null : { name, count, refreshed: false };
}

export function useImportPlaylist(close: () => void, retainFailed: (ids: string[]) => void) {
  const { settings } = useScraperSettings();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (inputs: string[]) => {
      const cookie = musicCookie(getActiveNeteaseCookie(settings));
      if (inputs.length === 1) {
        const list = await importPlaylist(client, inputs[0], cookie);
        if (!list) return "该歌单已导入";
        return list.refreshed
          ? `已更新「${list.name}」共 ${list.count} 首歌曲`
          : `已导入「${list.name}」共 ${list.count} 首歌曲`;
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
