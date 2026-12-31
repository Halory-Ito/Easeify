import { useMutation } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import {
  getActiveNeteaseCookie,
  readScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import {
  buildAlbumCoverKey,
  buildArtistCoverKey,
  scrapeAndSaveAlbum,
  scrapeAndSaveArtist,
  scrapeAndSaveTrack,
} from "@/features/scraper/utils/auto-scrape-runner";
import {
  type AlbumProfileRecord,
  type ArtistProfileRecord,
  buildAlbumProfileKey,
  getEaseifyDb,
  type Track,
} from "@/lib/db/db";
import { AVAILABLE_SCRAPER_PROVIDERS } from "@/lib/scraper/client";
import type { ScraperProviderId } from "@/lib/scraper/types";

export { buildAlbumCoverKey, buildArtistCoverKey };

function getProviderLabel(provider: ScraperProviderId): string {
  return AVAILABLE_SCRAPER_PROVIDERS.find((item) => item.id === provider)?.name ?? provider;
}

export function useArtistProfile(artistName: string): {
  profile: ArtistProfileRecord | null;
  isLoading: boolean;
} {
  const normalized = artistName.trim();
  const profile = useLiveQuery(async () => {
    if (!normalized) return null;
    const db = getEaseifyDb();
    if (!db) return null;
    return (await db.artistProfiles.get(normalized)) ?? null;
  }, [normalized]);

  return {
    profile: profile ?? null,
    isLoading: normalized.length > 0 && profile === undefined,
  };
}

export function useAlbumProfile(
  albumName: string,
  artist?: string,
): {
  profile: AlbumProfileRecord | null;
  isLoading: boolean;
} {
  const scopedKey = buildAlbumProfileKey(albumName, artist);
  const fallbackKey = buildAlbumProfileKey(albumName);

  const profile = useLiveQuery(async () => {
    if (!albumName.trim()) return null;
    const db = getEaseifyDb();
    if (!db) return null;
    const exact = await db.albumProfiles.get(scopedKey);
    if (exact) return exact;
    if (fallbackKey !== scopedKey) {
      return (await db.albumProfiles.get(fallbackKey)) ?? null;
    }
    return null;
  }, [albumName, scopedKey, fallbackKey]);

  return {
    profile: profile ?? null,
    isLoading: albumName.trim().length > 0 && profile === undefined,
  };
}

export function useScrapeArtistMutation() {
  return useMutation({
    mutationFn: async (artistName: string): Promise<ArtistProfileRecord | null> => {
      const normalized = artistName.trim();
      if (!normalized) return null;

      const settings = readScraperSettings();
      const toastId = toast.loading(`正在刮削艺术家「${normalized}」资料...`);

      try {
        const record = await scrapeAndSaveArtist(normalized, {
          provider: settings.provider,
          cookie: getActiveNeteaseCookie(settings) || undefined,
        });

        if (!record) {
          toast.error(`未找到艺术家「${normalized}」的在线资料`, { id: toastId });
          return null;
        }

        toast.success(`已刮削「${normalized}」资料（${getProviderLabel(record.provider)}）`, {
          id: toastId,
        });
        return record;
      } catch (err) {
        const message = err instanceof Error ? err.message : "刮削艺术家资料失败";
        toast.error(message, { id: toastId });
        throw err;
      }
    },
  });
}

export function useScrapeAlbumMutation() {
  return useMutation({
    mutationFn: async ({
      albumName,
      artist,
    }: {
      albumName: string;
      artist?: string;
    }): Promise<AlbumProfileRecord | null> => {
      const normalized = albumName.trim();
      if (!normalized) return null;

      const settings = readScraperSettings();
      const toastId = toast.loading(`正在刮削专辑「${normalized}」资料...`);

      try {
        const record = await scrapeAndSaveAlbum(normalized, artist, {
          provider: settings.provider,
          cookie: getActiveNeteaseCookie(settings) || undefined,
        });

        if (!record) {
          toast.error(`未找到专辑「${normalized}」的在线资料`, { id: toastId });
          return null;
        }

        toast.success(`已刮削「${normalized}」资料（${getProviderLabel(record.provider)}）`, {
          id: toastId,
        });
        return record;
      } catch (err) {
        const message = err instanceof Error ? err.message : "刮削专辑资料失败";
        toast.error(message, { id: toastId });
        throw err;
      }
    },
  });
}

export function useCanScrapeTrack(track?: Track | null) {
  const id = track?.source === "netease" ? track.id : undefined;
  const cloudId = useLiveQuery(async () => {
    if (!id) return null;
    const db = getEaseifyDb();
    if (!db) return null;
    const links = await db.playlistTracks.where("trackId").equals(id).toArray();
    if (!links.length) return null;
    const playlists = await db.playlists.bulkGet(links.map((link) => link.playlistId));
    return playlists.some((playlist) => playlist?.sourceId?.startsWith("cloud:")) ? id : null;
  }, [id]);
  return track?.source === "local" || Boolean(id && cloudId === id);
}

export function useScrapeTrackMutation() {
  return useMutation({
    mutationFn: async (track: Track): Promise<boolean> => {
      const settings = readScraperSettings();
      const toastId = toast.loading(`正在刮削「${track.title}」歌词与封面...`);

      try {
        const result = await scrapeAndSaveTrack(
          track,
          {
            provider: settings.provider,
            cookie: getActiveNeteaseCookie(settings) || undefined,
          },
          { preserveExisting: false, rematch: true },
        );

        if (!result) {
          toast.error(`未匹配到「${track.title}」的在线信息`, { id: toastId });
          return false;
        }

        if (result.updatedParts.length === 0) {
          toast.info(`已匹配「${result.matchedTitle}」，但暂无可补充的歌词或封面`, { id: toastId });
          return false;
        }

        toast.success(
          `已更新${result.updatedParts.join("与")}（${getProviderLabel(result.provider)}）`,
          { id: toastId },
        );
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : "刮削歌曲信息失败";
        toast.error(message, { id: toastId });
        throw err;
      }
    },
  });
}
