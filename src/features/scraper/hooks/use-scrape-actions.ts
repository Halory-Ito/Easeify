import { useMutation } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { toast } from "sonner";
import { getEaseifyDb, type Track, type ScrapeFailure } from "@/lib/db/db";
import { scraperClient } from "@/lib/scraper/client";
import { getActiveNeteaseCookie, readScraperSettings } from "./use-scraper-settings";
import {
  scrapeAndSaveTrack,
  scrapeAndSaveArtist,
  scrapeAndSaveAlbum,
} from "../utils/auto-scrape-runner";

function options() {
  const settings = readScraperSettings();
  return { provider: settings.provider, cookie: getActiveNeteaseCookie(settings) || undefined };
}

export function useTrackMatch(track: Track, onClose: () => void) {
  const [keyword, setKeyword] = useState(track.title);
  const search = useMutation({
    mutationFn: () =>
      scraperClient.searchTracks(
        {
          title: keyword.trim(),
          artists: keyword.trim() === track.title ? track.artists : undefined,
          limit: 12,
        },
        options(),
      ),
  });
  const select = useMutation({
    mutationFn: (providerTrackId: string) =>
      scrapeAndSaveTrack(track, options(), { providerTrackId, preserveExisting: true }),
    onSuccess: () => {
      toast.success("已关联歌曲并补充资料");
      onClose();
    },
    onError: () => toast.error("关联失败，可在设置中重试"),
  });
  return { keyword, setKeyword, search, select };
}

export function useScrapeFailures() {
  const failures = useLiveQuery(
    async () => getEaseifyDb()?.scrapeFailures.orderBy("updatedAt").reverse().toArray() ?? [],
    [],
    [],
  );
  const retry = useMutation({
    mutationFn: async (item: ScrapeFailure) => {
      const db = getEaseifyDb();
      if (!db) throw new Error();
      if (item.kind === "artist") await scrapeAndSaveArtist(item.name, options());
      else if (item.kind === "album") await scrapeAndSaveAlbum(item.name, item.artist, options());
      else {
        const track = await db.tracks.get(item.trackId ?? "");
        if (!track) {
          await db.scrapeFailures.delete(item.key);
          toast.info("歌曲已移除，已清理记录");
          return;
        }
        await scrapeAndSaveTrack(track, options(), {
          providerTrackId: item.providerTrackId,
          preserveExisting: true,
        });
      }
      toast.success("已更新资料");
    },
    onError: () => toast.error("重试失败，请检查网络或手动匹配"),
  });
  const [target, setTarget] = useState<Track | null>(null);
  async function match(item: ScrapeFailure) {
    const track = await getEaseifyDb()?.tracks.get(item.trackId ?? "");
    if (track) setTarget(track);
    else toast.info("本地歌曲不存在");
  }
  const dismiss = (key: string) => getEaseifyDb()?.scrapeFailures.delete(key);
  const dismissAll = () => getEaseifyDb()?.scrapeFailures.clear();
  return { failures, retry, match, target, setTarget, dismiss, dismissAll };
}
