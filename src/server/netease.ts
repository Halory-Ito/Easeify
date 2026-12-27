import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  NETEASE_AUDIO_LEVELS,
  type NeteaseAudioLevel,
  type NeteaseLyricsDTO,
  type NeteaseTrackQualityOption,
  type NeteaseTrackUrlResult,
} from "./netease-online";

export type {
  NeteaseAudioLevel,
  NeteaseLyricsDTO,
  NeteaseTrackQualityOption,
  NeteaseTrackUrlResult,
};
export { NETEASE_AUDIO_LEVELS };

export interface NeteaseTrackDTO {
  id: string;
  title: string;
  artists: string[];
  album: string;
  coverUrl?: string;
  durationSec: number;
}

export interface NeteaseArtistDTO {
  id: string;
  name: string;
  alias?: string[];
  avatarUrl?: string;
  musicCount?: number;
  albumCount?: number;
}

export interface NeteaseAlbumDTO {
  id: string;
  name: string;
  artists: string[];
  coverUrl?: string;
  trackCount?: number;
  publishTime?: number;
}

export interface NeteasePlaylistDTO {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  tracks: NeteaseTrackDTO[];
}

const optionalCookieSchema = z
  .string()
  .max(16384)
  .regex(/^MUSIC_U=[^;\s]+$/)
  .optional();

const numericIdSchema = z.string().regex(/^[1-9]\d{0,18}$/);

const searchInputSchema = z.object({
  keyword: z.string().trim().min(1).max(200),
  limit: z.number().int().min(1).max(50).default(20),
  offset: z.number().int().min(0).max(500).default(0),
  cookie: optionalCookieSchema,
});

const trackUrlInputSchema = z.object({
  trackId: numericIdSchema,
  level: z.enum(NETEASE_AUDIO_LEVELS).default("exhigh"),
  cookie: optionalCookieSchema,
});

const lyricsInputSchema = z.object({
  trackId: numericIdSchema,
  cookie: optionalCookieSchema,
});

const playlistInputSchema = z.object({
  playlistId: numericIdSchema,
  cookie: optionalCookieSchema,
});

async function loadNeteaseApi() {
  const { createRequire } = await import("node:module");
  return createRequire(import.meta.url)("@neteasecloudmusicapienhanced/api");
}

export const searchNeteaseFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => searchInputSchema.parse(input))
  .handler(async ({ data }): Promise<{ tracks: NeteaseTrackDTO[]; total: number }> => {
    try {
      const [api, { searchNeteaseTracks }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      return await searchNeteaseTracks(api, data);
    } catch {
      throw new Error("网易云在线搜索失败，请稍后重试");
    }
  });

export const searchNeteaseArtistsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => searchInputSchema.parse(input))
  .handler(async ({ data }): Promise<{ artists: NeteaseArtistDTO[]; total: number }> => {
    try {
      const [api, { searchNeteaseArtists }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      return await searchNeteaseArtists(api, data);
    } catch {
      throw new Error("网易云艺术家搜索失败，请稍后重试");
    }
  });

export const searchNeteaseAlbumsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => searchInputSchema.parse(input))
  .handler(async ({ data }): Promise<{ albums: NeteaseAlbumDTO[]; total: number }> => {
    try {
      const [api, { searchNeteaseAlbums }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      return await searchNeteaseAlbums(api, data);
    } catch {
      throw new Error("网易云专辑搜索失败，请稍后重试");
    }
  });

export const getNeteaseArtistTopSongsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ artistId: numericIdSchema, cookie: optionalCookieSchema }).parse(input),
  )
  .handler(async ({ data }): Promise<NeteaseTrackDTO[]> => {
    try {
      const [api, { fetchNeteaseArtistTopSongs }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      return await fetchNeteaseArtistTopSongs(api, data);
    } catch {
      throw new Error("获取艺术家热门歌曲失败，请稍后重试");
    }
  });

export const getNeteaseAlbumTracksFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ albumId: numericIdSchema, cookie: optionalCookieSchema }).parse(input),
  )
  .handler(
    async ({ data }): Promise<{ album: NeteaseAlbumDTO | null; tracks: NeteaseTrackDTO[] }> => {
      try {
        const [api, { fetchNeteaseAlbumDetailTracks }] = await Promise.all([
          loadNeteaseApi(),
          import("./netease-online"),
        ]);
        return await fetchNeteaseAlbumDetailTracks(api, data);
      } catch {
        throw new Error("获取专辑曲目失败，请稍后重试");
      }
    },
  );

export const getNeteaseTrackUrlFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => trackUrlInputSchema.parse(input))
  .handler(async ({ data }): Promise<NeteaseTrackUrlResult> => {
    try {
      const [api, { resolveNeteaseTrackUrl }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      return await resolveNeteaseTrackUrl(api, data);
    } catch {
      return { url: null };
    }
  });

export const getNeteaseLyricsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => lyricsInputSchema.parse(input))
  .handler(async ({ data }): Promise<NeteaseLyricsDTO | null> => {
    try {
      const [api, { fetchNeteaseLyrics }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      return await fetchNeteaseLyrics(api, data);
    } catch {
      return null;
    }
  });

const qualitiesInputSchema = lyricsInputSchema.extend({ download: z.boolean().optional() });
export const getNeteaseTrackQualitiesFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => qualitiesInputSchema.parse(input))
  .handler(async ({ data }): Promise<NeteaseTrackQualityOption[]> => {
    try {
      const [api, { scanDownloadQualities, scanPlaybackQualities }] = await Promise.all([
        loadNeteaseApi(),
        import("./netease-online"),
      ]);
      if (data.download) {
        const { getCloudFile } = await import("@/lib/netease-core/cloud");
        const [cloudFile, options] = await Promise.all([
          getCloudFile(api, data).catch(() => undefined),
          scanDownloadQualities(api, data).catch(() => []),
        ]);
        return cloudFile
          ? [...options, { level: cloudFile.level, cloudFile, playable: false, downloadable: true }]
          : options;
      }
      return await scanPlaybackQualities(api, data);
    } catch {
      return [];
    }
  });

export const downloadNeteaseTrackFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    trackUrlInputSchema.extend({ cloud: z.boolean().optional() }).parse(input),
  )
  .handler(async ({ data }): Promise<Response> => {
    const [api, { resolveNeteaseTrackUrl }] = await Promise.all([
      loadNeteaseApi(),
      import("./netease-online"),
    ]);
    const resolved = data.cloud
      ? await (await import("@/lib/netease-core/cloud")).resolveCloudDownload(api, data)
      : await resolveNeteaseTrackUrl(api, data, "download");
    if (!resolved.url) {
      return Response.json(
        { error: "无法确认所选音质的完整音频，已停止下载。请检查账号权限或选择其他音质" },
        { status: 404 },
      );
    }

    const upstream = await fetch(resolved.url, {
      headers: {
        Referer: "https://music.163.com/",
      },
    });
    if (!upstream.ok || !upstream.body) {
      return Response.json({ error: "拉取在线音频流失败，请稍后重试" }, { status: 502 });
    }

    const headers = new Headers();
    headers.set("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
    const contentLength =
      upstream.headers.get("content-length") || (resolved.size ? String(resolved.size) : "");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }
    if (resolved.format) {
      headers.set("X-Easeify-Format", resolved.format);
    }
    if (resolved.level) {
      headers.set("X-Easeify-Level", resolved.level);
    }
    headers.set("X-Easeify-Trial", resolved.isTrial ? "1" : "0");

    return new Response(upstream.body, { status: 200, headers });
  });

export const getMusicCloudFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ cookie: optionalCookieSchema.unwrap(), offset: z.number().int().nonnegative() })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { loadMusicCloud } = await import("./netease-playlist");
    return loadMusicCloud(await loadNeteaseApi(), data.cookie, data.offset);
  });

export const getUserPlaylistsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ cookie: optionalCookieSchema.unwrap(), offset: z.number().int().nonnegative() })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { loadUserPlaylists } = await import("./netease-playlist");
    return loadUserPlaylists(await loadNeteaseApi(), data.cookie, data.offset);
  });

export const getNeteasePlaylistFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => playlistInputSchema.parse(input))
  .handler(async ({ data }): Promise<NeteasePlaylistDTO | null> => {
    const { loadPlaylist } = await import("./netease-playlist");
    return loadPlaylist(await loadNeteaseApi(), data.playlistId, data.cookie);
  });

const reportSchema = z.object({
  id: numericIdSchema,
  time: z.number().int().positive().max(86400),
  cookie: z
    .string()
    .min(1)
    .max(16384)
    .regex(/^MUSIC_U=[^;\s]+$/),
});

export const reportListeningFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => reportSchema.parse(input))
  .handler(async ({ data }): Promise<boolean> => {
    try {
      const api = (await loadNeteaseApi()) as {
        scrobble: (params: typeof data & { sourceid: number }) => Promise<{
          body: {
            code: number;
            details?: { startplay?: { code: number }; play?: { code: number } };
          };
        }>;
      };
      const { body } = await api.scrobble({ ...data, sourceid: 0 });
      return (
        body.code === 200 &&
        body.details?.startplay?.code === 200 &&
        body.details?.play?.code === 200
      );
    } catch {
      return false;
    }
  });

export const getHomeRecommendationsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        cookie: z
          .string()
          .max(16384)
          .regex(/^MUSIC_U=[^;\s]+$/),
      })
      .parse(input),
  )
  .handler(
    async ({
      data,
    }): Promise<{ radar: NeteaseTrackDTO[] | null; daily: NeteaseTrackDTO[] | null } | null> => {
      try {
        const [api, { loadRecommendations }] = await Promise.all([
          loadNeteaseApi(),
          import("./netease-recommendations"),
        ]);
        return await loadRecommendations(api, data.cookie);
      } catch {
        throw new Error("暂时无法获取网易云推荐");
      }
    },
  );

export const getUserProfileFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        cookie: z
          .string()
          .max(16384)
          .regex(/^MUSIC_U=[^;\s]+$/),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const [api, { loadUserProfile }] = await Promise.all([
        loadNeteaseApi(),
        import("@/lib/netease-core/profile"),
      ]);
      return await loadUserProfile(api, data.cookie);
    } catch {
      throw new Error("暂时无法获取网易云用户信息");
    }
  });
