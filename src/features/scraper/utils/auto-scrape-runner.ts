import { mergeCredits } from "@/lib/scraper/track-info";
import { toast } from "sonner";
import {
  getActiveNeteaseCookie,
  readScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import { planAutoScrapeTargets } from "@/features/scraper/utils/auto-scrape-planner";
import {
  type AlbumProfileRecord,
  type ArtistProfileRecord,
  buildAlbumProfileKey,
  getEaseifyDb,
  type Track,
  type ScrapeFailure,
} from "@/lib/db/db";
import { base64ToBlob, scraperClient } from "@/lib/scraper/client";
import type { ScraperProviderId, ScraperRequestOptions } from "@/lib/scraper/types";

const AUTO_SCRAPE_REQUEST_DELAY_MS = 200;

const inFlightTrackIds = new Set<string>();
const inFlightArtists = new Set<string>();
const inFlightAlbumKeys = new Set<string>();

export interface AutoScrapeSummary {
  updatedTracks: number;
  updatedArtists: number;
  updatedAlbums: number;
  failedCount: number;
}

export function buildArtistCoverKey(artistName: string): string {
  return `artist:${artistName.trim().toLowerCase()}`;
}

export function buildAlbumCoverKey(albumName: string, artist?: string): string {
  return `album:${buildAlbumProfileKey(albumName, artist)}`;
}

async function cacheRemoteCover(coverKey: string, url?: string): Promise<boolean> {
  if (!url) return false;
  const db = getEaseifyDb();
  if (!db) return false;
  try {
    const payload = await scraperClient.fetchImage(url);
    if (!payload) return false;
    const blob = base64ToBlob(payload.base64, payload.mimeType);
    await db.covers.put({
      trackId: coverKey,
      blob,
      mimeType: payload.mimeType,
      updatedAt: Date.now(),
    });
    return true;
  } catch {
    return false;
  }
}

export function buildArtistBackgroundKey(name: string) {
  return "artist-background:" + name.trim().toLowerCase();
}

async function recorded<T>(
  target: Omit<ScrapeFailure, "attempts" | "updatedAt" | "reason">,
  run: () => Promise<T | null>,
) {
  const db = getEaseifyDb();
  if (!db) throw new Error("本地数据库不可用");
  try {
    const result = await run();
    if (!result) throw new Error("未找到匹配的资料");
    await db.scrapeFailures.delete(target.key);
    return result;
  } catch (error) {
    await db.transaction("rw", db.scrapeFailures, async () => {
      const old = await db.scrapeFailures.get(target.key);
      await db.scrapeFailures.put({
        ...target,
        attempts: (old?.attempts ?? 0) + 1,
        updatedAt: Date.now(),
        reason:
          error instanceof Error && error.message === "未找到匹配的资料"
            ? error.message
            : "请求或保存失败",
      });
    });
    throw error;
  }
}

export function scrapeAndSaveArtist(name: string, options: ScraperRequestOptions) {
  return recorded({ kind: "artist", key: buildArtistCoverKey(name), name }, () =>
    saveArtist(name, options),
  );
}
export function scrapeAndSaveAlbum(
  name: string,
  artist: string | undefined,
  options: ScraperRequestOptions,
) {
  return recorded({ kind: "album", key: buildAlbumCoverKey(name, artist), name, artist }, () =>
    saveAlbum(name, artist, options),
  );
}
export function scrapeAndSaveTrack(
  track: Track,
  options: ScraperRequestOptions,
  mode?: { preserveExisting?: boolean; providerTrackId?: string; rematch?: boolean },
) {
  return recorded(
    {
      kind: "track",
      key: "track:" + track.id,
      name: track.title,
      trackId: track.id,
      providerTrackId: mode?.providerTrackId,
    },
    () => saveTrack(track, options, mode),
  );
}

async function saveArtist(
  artistName: string,
  options: ScraperRequestOptions,
): Promise<ArtistProfileRecord | null> {
  const normalized = artistName.trim();
  const db = getEaseifyDb();
  if (!normalized || !db) return null;

  const scraped = await scraperClient.scrapeArtist({ name: normalized }, options);
  if (!scraped) return null;

  const record: ArtistProfileRecord = {
    name: normalized,
    provider: scraped.provider,
    providerId: scraped.providerId,
    aliases: scraped.aliases,
    avatarUrl: scraped.avatarUrl,
    coverUrl: scraped.coverUrl,
    briefDesc: scraped.briefDesc,
    introduction: scraped.introduction,
    musicCount: scraped.musicCount,
    albumCount: scraped.albumCount,
    updatedAt: Date.now(),
  };

  await db.artistProfiles.put(record);
  if (scraped.avatarUrl) {
    await cacheRemoteCover(buildArtistCoverKey(normalized), scraped.avatarUrl);
  }
  if (
    scraped.coverUrl &&
    !(await cacheRemoteCover(buildArtistBackgroundKey(normalized), scraped.coverUrl))
  )
    throw new Error("背景图缓存失败");
  return record;
}

async function saveAlbum(
  albumName: string,
  artist: string | undefined,
  options: ScraperRequestOptions,
): Promise<AlbumProfileRecord | null> {
  const normalized = albumName.trim();
  const db = getEaseifyDb();
  if (!normalized || !db) return null;

  const scraped = await scraperClient.scrapeAlbum({ name: normalized, artist }, options);
  if (!scraped) return null;

  const key = buildAlbumProfileKey(normalized, artist);
  const record: AlbumProfileRecord = {
    key,
    name: normalized,
    artists: scraped.artists,
    provider: scraped.provider,
    providerId: scraped.providerId,
    coverUrl: scraped.coverUrl,
    description: scraped.description,
    company: scraped.company,
    subType: scraped.subType,
    publishTime: scraped.publishTime,
    songs: scraped.songs,
    trackCount: scraped.trackCount,
    updatedAt: Date.now(),
  };

  await db.albumProfiles.put(record);
  if (scraped.coverUrl) {
    await cacheRemoteCover(buildAlbumCoverKey(normalized, artist), scraped.coverUrl);
  }
  return record;
}

export interface ScrapeTrackSaveResult {
  matchedTitle: string;
  provider: ScraperProviderId;
  updatedParts: string[];
}

async function saveTrack(
  track: Track,
  options: ScraperRequestOptions,
  mode?: { preserveExisting?: boolean; providerTrackId?: string; rematch?: boolean },
): Promise<ScrapeTrackSaveResult | null> {
  const db = getEaseifyDb();
  if (!db) return null;

  const latest = await db.tracks.get(track.id);
  if (!latest) return null;
  track = latest;
  const result = await scraperClient.scrapeTrackMetadata(
    {
      providerTrackId:
        mode?.providerTrackId ?? (mode?.rematch ? undefined : track.onlineMatch?.providerId),
      title: track.title,
      artists: track.artists,
      album: track.album,
      durationSec: track.durationSec,
    },
    options,
  );

  if (!result) return null;

  const preserveExisting = mode?.preserveExisting ?? false;
  const now = Date.now();
  const updates: Partial<Track> = { onlineMatch: mergeCredits(result.match, result.lyrics?.lrc) };
  const updatedParts: string[] = ["歌曲资料"];

  if (preserveExisting && track.hasLyrics && result.lyrics?.romalrc) {
    const current = await db.lyrics.get(track.id);
    if (current && !current.romalrc)
      await db.lyrics.update(track.id, { romalrc: result.lyrics.romalrc });
  }
  const shouldWriteLyrics = Boolean(result.lyrics?.lrc) && (!preserveExisting || !track.hasLyrics);
  if (shouldWriteLyrics && result.lyrics?.lrc) {
    await db.lyrics.put({
      trackId: track.id,
      lrc: result.lyrics.lrc,
      tlyric: result.lyrics.tlyric,
      romalrc: result.lyrics.romalrc,
      yrc: result.lyrics.yrc,
      updatedAt: now,
    });
    updates.hasLyrics = true;
    updatedParts.push("歌词");
  }

  const hasExistingCover = Boolean(track.hasCover || track.coverUrl);
  const shouldWriteCover =
    Boolean(result.match.coverUrl) && (!preserveExisting || !hasExistingCover);
  if (shouldWriteCover && result.match.coverUrl) {
    const cached = await cacheRemoteCover(track.id, result.match.coverUrl);
    if (cached) {
      updates.hasCover = true;
    } else if (!track.hasCover) {
      updates.coverUrl = result.match.coverUrl;
    }
    updatedParts.push("封面");
  }

  if (!(await db.tracks.update(track.id, updates))) throw new Error("歌曲已移除");

  return {
    matchedTitle: result.match.title,
    provider: result.match.provider,
    updatedParts,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatAutoScrapeSummary(summary: AutoScrapeSummary): string | null {
  const parts: string[] = [];
  if (summary.updatedTracks > 0) parts.push(`${summary.updatedTracks} 首歌曲`);
  if (summary.updatedArtists > 0) parts.push(`${summary.updatedArtists} 位艺术家`);
  if (summary.updatedAlbums > 0) parts.push(`${summary.updatedAlbums} 张专辑`);
  return parts.length > 0 ? parts.join("、") : null;
}

/**
 * Automatically scrapes missing metadata for newly scanned tracks, artists, and albums
 * when the user has enabled `autoScrape` in Settings.
 */
export async function scheduleAutoScrapeForTracks(
  addedTracks: Track[],
  options?: { silent?: boolean },
): Promise<AutoScrapeSummary | null> {
  if (addedTracks.length === 0) return null;

  const settings = readScraperSettings();
  if (!settings.autoScrape) return null;

  const db = getEaseifyDb();
  if (!db) return null;

  const [existingArtistKeys, existingAlbumKeys] = await Promise.all([
    db.artistProfiles.toCollection().primaryKeys(),
    db.albumProfiles.toCollection().primaryKeys(),
  ]);

  const rawPlan = planAutoScrapeTargets(
    addedTracks,
    new Set(existingArtistKeys),
    new Set(existingAlbumKeys),
  );

  const tracks = rawPlan.tracks.filter((track) => !inFlightTrackIds.has(track.id));
  const artists = rawPlan.artists.filter((name) => !inFlightArtists.has(name.toLowerCase()));
  const albums = rawPlan.albums.filter((album) => !inFlightAlbumKeys.has(album.key));

  const totalTasks = tracks.length + artists.length + albums.length;
  if (totalTasks === 0) return null;

  for (const track of tracks) inFlightTrackIds.add(track.id);
  for (const name of artists) inFlightArtists.add(name.toLowerCase());
  for (const album of albums) inFlightAlbumKeys.add(album.key);

  const requestOptions: ScraperRequestOptions = {
    provider: settings.provider,
    cookie: getActiveNeteaseCookie(settings) || undefined,
  };

  const silent = options?.silent ?? false;
  const progressText = (done: number) => `正在自动刮削 · 已处理 ${done}/${totalTasks} 项`;
  const toastId = silent ? undefined : toast.loading(progressText(0));

  const summary: AutoScrapeSummary = {
    updatedTracks: 0,
    updatedArtists: 0,
    updatedAlbums: 0,
    failedCount: 0,
  };

  let completedTasks = 0;
  const waitIfMore = async () => {
    completedTasks += 1;
    if (completedTasks < totalTasks) {
      if (toastId !== undefined) {
        toast.loading(progressText(completedTasks), { id: toastId });
      }
      await delay(AUTO_SCRAPE_REQUEST_DELAY_MS);
    }
  };

  try {
    for (const artistName of artists) {
      try {
        const saved = await scrapeAndSaveArtist(artistName, requestOptions);
        if (saved) summary.updatedArtists += 1;
      } catch {
        summary.failedCount += 1;
      }
      await waitIfMore();
    }

    for (const albumTarget of albums) {
      try {
        const saved = await scrapeAndSaveAlbum(
          albumTarget.albumName,
          albumTarget.artist,
          requestOptions,
        );
        if (saved) summary.updatedAlbums += 1;
      } catch {
        summary.failedCount += 1;
      }
      await waitIfMore();
    }

    for (const track of tracks) {
      try {
        const saved = await scrapeAndSaveTrack(track, requestOptions, { preserveExisting: true });
        if (saved && saved.updatedParts.length > 0) {
          summary.updatedTracks += 1;
        }
      } catch {
        summary.failedCount += 1;
      }
      await waitIfMore();
    }

    const summaryText = formatAutoScrapeSummary(summary);
    if (!silent) {
      if (summaryText) {
        toast.success(`自动刮削完成：补充 ${summaryText}`, { id: toastId });
      } else if (summary.failedCount > 0) {
        toast.warning("自动刮削未获取到新的在线资料", { id: toastId });
      } else {
        toast.info("自动刮削完成，暂无可补充的在线资料", { id: toastId });
      }
    } else if (summaryText) {
      toast.success(`自动刮削完成：补充 ${summaryText}`);
    }

    return summary;
  } finally {
    for (const track of tracks) inFlightTrackIds.delete(track.id);
    for (const name of artists) inFlightArtists.delete(name.toLowerCase());
    for (const album of albums) inFlightAlbumKeys.delete(album.key);
  }
}
