import { z } from "zod";
import {
  NETEASE_AUDIO_LEVELS,
  normalizeNeteaseAudioLevel,
  type NeteaseAlbumDTO,
  type NeteaseArtistDTO,
  type NeteaseAudioLevel,
  type NeteaseLyricsDTO,
  type NeteaseTrackDTO,
  type NeteaseTrackQualityOption,
  type NeteaseTrackUrlResult,
} from "./types";

export { NETEASE_AUDIO_LEVELS, normalizeNeteaseAudioLevel };
export type {
  NeteaseAudioLevel,
  NeteaseLyricsDTO,
  NeteaseTrackQualityOption,
  NeteaseTrackUrlResult,
};

interface RawResponse {
  body: Record<string, unknown>;
  cookie?: string[];
}

type ApiMethod = (params?: Record<string, unknown>) => Promise<RawResponse>;

export interface NeteaseOnlineApi {
  cloudsearch: ApiMethod;
  song_url_v1: ApiMethod;
  song_url?: ApiMethod;
  song_detail?: ApiMethod;
  song_music_detail?: ApiMethod;
  artist_top_song?: ApiMethod;
  album?: ApiMethod;
  lyric_new?: ApiMethod;
  lyric: ApiMethod;
  register_anonimous?: ApiMethod;
}

const ANON_COOKIE_TTL_MS = 1000 * 60 * 60 * 12;
let cachedAnonCookie: { value: string; expiresAt: number } | null = null;

const rawSongSchema = z.object({
  id: z.coerce.string().regex(/^[1-9]\d*$/),
  name: z.string().trim().min(1),
  ar: z.array(z.object({ name: z.string() })).catch([]),
  al: z.object({ name: z.string().catch(""), picUrl: z.string().optional() }).optional(),
  dt: z.number().nonnegative().catch(0),
});

const rawArtistSchema = z.object({
  id: z.coerce.string().regex(/^[1-9]\d*$/),
  name: z.string().trim().min(1),
  alias: z.array(z.string()).catch([]),
  picUrl: z.string().optional(),
  img1v1Url: z.string().optional(),
  musicSize: z.number().nonnegative().optional(),
  albumSize: z.number().nonnegative().optional(),
});

const rawAlbumSchema = z.object({
  id: z.coerce.string().regex(/^[1-9]\d*$/),
  name: z.string().trim().min(1),
  picUrl: z.string().optional(),
  artist: z.object({ name: z.string().optional() }).optional(),
  artists: z.array(z.object({ name: z.string().optional() })).catch([]),
  size: z.number().nonnegative().optional(),
  publishTime: z.number().nonnegative().optional(),
});

const rawUrlItemSchema = z.object({
  id: z.coerce.string().optional(),
  url: z.string().nullable().optional(),
  br: z.number().nonnegative().optional(),
  size: z.number().nonnegative().optional(),
  type: z.string().optional(),
  level: z.string().optional(),
  freeTrialInfo: z
    .object({
      start: z.number().nonnegative().catch(0),
      end: z.number().nonnegative().catch(0),
    })
    .nullable()
    .optional(),
});

export function toSafeHttpsAudioUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith("http://")
    ? `https://${trimmed.slice("http://".length)}`
    : trimmed;
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function toSafeCoverUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || typeof rawUrl !== "string") return undefined;
  const upgraded = rawUrl.trim().replace(/^http:/i, "https:");
  return /^https:\/\/[\w.-]+\.music\.126\.net\//i.test(upgraded) ? upgraded : undefined;
}

export async function resolveNeteaseCookie(
  api: Pick<NeteaseOnlineApi, "register_anonimous">,
  userCookie?: string,
): Promise<string | undefined> {
  const cleaned = userCookie?.trim();
  if (cleaned) return cleaned;

  const now = Date.now();
  if (cachedAnonCookie && cachedAnonCookie.expiresAt > now) {
    return cachedAnonCookie.value;
  }

  if (!api.register_anonimous) return undefined;
  try {
    const res = await api.register_anonimous({ crypto: "weapi" });
    const bodyCookie = res.body?.cookie;
    const rawCookie =
      typeof bodyCookie === "string"
        ? bodyCookie
        : Array.isArray(res.cookie)
          ? res.cookie.join("; ")
          : "";
    if (rawCookie.trim()) {
      cachedAnonCookie = {
        value: rawCookie.trim(),
        expiresAt: now + ANON_COOKIE_TTL_MS,
      };
      return cachedAnonCookie.value;
    }
  } catch {
    // Continue without cookie if anonymous registration fails.
  }
  return undefined;
}

export function parseSearchTracks(raw: unknown): NeteaseTrackDTO[] {
  if (!Array.isArray(raw)) return [];
  const tracks: NeteaseTrackDTO[] = [];
  for (const item of raw) {
    const parsed = rawSongSchema.safeParse(item);
    if (!parsed.success) continue;
    const { id, name, ar, al, dt } = parsed.data;
    tracks.push({
      id,
      title: name,
      artists: ar.map((artist) => artist.name.trim()).filter(Boolean),
      album: al?.name ?? "",
      coverUrl: toSafeCoverUrl(al?.picUrl),
      durationSec: Math.round(dt / 1000),
    });
  }
  return tracks;
}

export async function searchNeteaseTracks(
  api: NeteaseOnlineApi,
  params: { keyword: string; limit: number; offset: number; cookie?: string },
): Promise<{ tracks: NeteaseTrackDTO[]; total: number }> {
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const res = await api.cloudsearch({
    keywords: params.keyword,
    type: 1,
    limit: params.limit,
    offset: params.offset,
    cookie,
  });
  const result = res.body?.result as { songs?: unknown; songCount?: unknown } | undefined;
  const tracks = parseSearchTracks(result?.songs);
  const total =
    typeof result?.songCount === "number" && Number.isFinite(result.songCount)
      ? Math.max(tracks.length, result.songCount)
      : tracks.length;
  return { tracks, total };
}

export function parseSearchArtists(raw: unknown): NeteaseArtistDTO[] {
  if (!Array.isArray(raw)) return [];
  const artists: NeteaseArtistDTO[] = [];
  for (const item of raw) {
    const parsed = rawArtistSchema.safeParse(item);
    if (!parsed.success) continue;
    const { id, name, alias, picUrl, img1v1Url, musicSize, albumSize } = parsed.data;
    artists.push({
      id,
      name,
      alias: alias.map((v) => v.trim()).filter(Boolean),
      avatarUrl: toSafeCoverUrl(picUrl ?? img1v1Url),
      musicCount: musicSize,
      albumCount: albumSize,
    });
  }
  return artists;
}

export async function searchNeteaseArtists(
  api: NeteaseOnlineApi,
  params: { keyword: string; limit: number; offset: number; cookie?: string },
): Promise<{ artists: NeteaseArtistDTO[]; total: number }> {
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const res = await api.cloudsearch({
    keywords: params.keyword,
    type: 100,
    limit: params.limit,
    offset: params.offset,
    cookie,
  });
  const result = res.body?.result as { artists?: unknown; artistCount?: unknown } | undefined;
  const artists = parseSearchArtists(result?.artists);
  const total =
    typeof result?.artistCount === "number" && Number.isFinite(result.artistCount)
      ? Math.max(artists.length, result.artistCount)
      : artists.length;
  return { artists, total };
}

export function parseSearchAlbums(raw: unknown): NeteaseAlbumDTO[] {
  if (!Array.isArray(raw)) return [];
  const albums: NeteaseAlbumDTO[] = [];
  for (const item of raw) {
    const parsed = rawAlbumSchema.safeParse(item);
    if (!parsed.success) continue;
    const { id, name, picUrl, artist, artists, size, publishTime } = parsed.data;
    const names = new Set<string>();
    for (const ref of artists) {
      if (ref.name?.trim()) names.add(ref.name.trim());
    }
    if (artist?.name?.trim()) names.add(artist.name.trim());
    albums.push({
      id,
      name,
      artists: Array.from(names),
      coverUrl: toSafeCoverUrl(picUrl),
      trackCount: size,
      publishTime: publishTime && publishTime > 0 ? publishTime : undefined,
    });
  }
  return albums;
}

export async function searchNeteaseAlbums(
  api: NeteaseOnlineApi,
  params: { keyword: string; limit: number; offset: number; cookie?: string },
): Promise<{ albums: NeteaseAlbumDTO[]; total: number }> {
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const res = await api.cloudsearch({
    keywords: params.keyword,
    type: 10,
    limit: params.limit,
    offset: params.offset,
    cookie,
  });
  const result = res.body?.result as { albums?: unknown; albumCount?: unknown } | undefined;
  const albums = parseSearchAlbums(result?.albums);
  const total =
    typeof result?.albumCount === "number" && Number.isFinite(result.albumCount)
      ? Math.max(albums.length, result.albumCount)
      : albums.length;
  return { albums, total };
}

export async function fetchNeteaseArtistTopSongs(
  api: NeteaseOnlineApi,
  params: { artistId: string; cookie?: string },
): Promise<NeteaseTrackDTO[]> {
  if (!api.artist_top_song) return [];
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const res = await api.artist_top_song({ id: params.artistId, cookie });
  return parseSearchTracks(res.body?.songs);
}

export async function fetchNeteaseAlbumDetailTracks(
  api: NeteaseOnlineApi,
  params: { albumId: string; cookie?: string },
): Promise<{ album: NeteaseAlbumDTO | null; tracks: NeteaseTrackDTO[] }> {
  if (!api.album) return { album: null, tracks: [] };
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const res = await api.album({ id: params.albumId, cookie });
  const albums = res.body?.album ? parseSearchAlbums([res.body.album]) : [];
  const tracks = parseSearchTracks(res.body?.songs);
  return { album: albums[0] ?? null, tracks };
}

function parseTrackUrlItem(raw: unknown): NeteaseTrackUrlResult | null {
  const parsed = rawUrlItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const url = toSafeHttpsAudioUrl(parsed.data.url);
  if (!url) return null;
  const trial = parsed.data.freeTrialInfo;
  const isTrial = Boolean(trial && trial.end > trial.start);
  return {
    url,
    level: parsed.data.level,
    format: parsed.data.type ? parsed.data.type.toUpperCase() : undefined,
    bitrateKbps:
      typeof parsed.data.br === "number" && parsed.data.br > 0
        ? Math.round(parsed.data.br / 1000)
        : undefined,
    size: parsed.data.size,
    isTrial,
    trialStartSec: isTrial ? trial?.start : undefined,
    trialEndSec: isTrial ? trial?.end : undefined,
  };
}

const BITRATE_BY_LEVEL: Partial<Record<NeteaseAudioLevel, number>> = {
  standard: 128_000,
  higher: 192_000,
  exhigh: 320_000,
  lossless: 999_000,
  hires: 1_999_000,
};

function fallbackLevelsFor(level: NeteaseAudioLevel): NeteaseAudioLevel[] {
  if (!BITRATE_BY_LEVEL[level]) return [level, ...fallbackLevelsFor("hires")];
  const idx = NETEASE_AUDIO_LEVELS.indexOf(level);
  if (idx <= 0) return [level];
  return NETEASE_AUDIO_LEVELS.slice(0, idx + 1).reverse();
}

export async function resolveNeteaseTrackUrl(
  api: NeteaseOnlineApi,
  params: { trackId: string; level: NeteaseAudioLevel; cookie?: string },
  purpose: "playback" | "download" = "playback",
): Promise<NeteaseTrackUrlResult> {
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  let receivedResponse = false;
  const strict = purpose === "download";
  const levels = strict ? [params.level] : fallbackLevelsFor(params.level);
  const cryptos = cookie ? (["eapi", "weapi"] as const) : (["weapi", "eapi"] as const);

  for (const candidateLevel of levels) {
    for (const crypto of cryptos) {
      try {
        const res = await api.song_url_v1({
          id: params.trackId,
          level: candidateLevel,
          cookie,
          crypto,
        });
        const list = Array.isArray(res.body?.data) ? res.body.data : [];
        if (list.length) receivedResponse = true;
        const parsed = parseTrackUrlItem(list[0]);
        if (
          strict &&
          parsed &&
          (parsed.isTrial ||
            normalizeNeteaseAudioLevel(parsed.level) !== params.level ||
            ((params.level === "hires" || params.level === "lossless") && parsed.format !== "FLAC"))
        ) {
          return { url: null };
        }
        if (parsed) return parsed;
      } catch {
        // Try next encryption mode or lower quality tier.
      }
    }
  }

  if (strict && !receivedResponse) throw new Error("暂时无法查询下载音质，请稍后重试");
  if (!strict && api.song_url) {
    try {
      const res = await api.song_url({
        id: params.trackId,
        br: BITRATE_BY_LEVEL[params.level] ?? BITRATE_BY_LEVEL.hires,
        cookie,
      });
      const list = Array.isArray(res.body?.data) ? res.body.data : [];
      const parsed = parseTrackUrlItem(list[0]);
      if (parsed) return parsed;
    } catch {
      // Return empty result below.
    }
  }

  return { url: null };
}

async function probeStrictTrackUrl(
  api: NeteaseOnlineApi,
  params: { trackId: string; level: NeteaseAudioLevel; cookie?: string },
): Promise<NeteaseTrackUrlResult | null> {
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const cryptos = cookie ? (["eapi", "weapi"] as const) : (["weapi", "eapi"] as const);

  for (const crypto of cryptos) {
    try {
      const res = await api.song_url_v1({
        id: params.trackId,
        level: params.level,
        cookie,
        crypto,
      });
      const list = Array.isArray(res.body?.data) ? res.body.data : [];
      const parsed = parseTrackUrlItem(list[0]);
      if (parsed) return parsed;
    } catch {
      // Try next encryption mode.
    }
  }

  return null;
}

function matchesRequestedLevel(
  result: NeteaseTrackUrlResult | null,
  requestedLevel: NeteaseAudioLevel,
): boolean {
  if (!result?.url) return false;
  if (normalizeNeteaseAudioLevel(result.level) !== requestedLevel) return false;
  if ((requestedLevel === "hires" || requestedLevel === "lossless") && result.format !== "FLAC") {
    return false;
  }
  return true;
}

export async function scanPlaybackQualities(
  api: NeteaseOnlineApi,
  params: { trackId: string; cookie?: string },
): Promise<NeteaseTrackQualityOption[]> {
  const options = await fetchNeteaseTrackQualities(api, params);
  const probeStates: Array<{ option: NeteaseTrackQualityOption; full: boolean; trial: boolean }> =
    [];

  // Check metadata only. Never expose or cache the signed URLs in the list.
  for (const option of options) {
    if (!option.playable) {
      probeStates.push({ option, full: false, trial: false });
      continue;
    }

    const result = await probeStrictTrackUrl(api, {
      trackId: params.trackId,
      cookie: params.cookie,
      level: option.level,
    });
    const matched = matchesRequestedLevel(result, option.level);
    probeStates.push({
      option,
      full: matched && !result?.isTrial,
      trial: matched && Boolean(result?.isTrial),
    });
  }

  const hasFullStream = probeStates.some((state) => state.full);
  for (const state of probeStates) {
    state.option.playable = hasFullStream ? state.full : state.trial;
  }

  return options;
}

export async function scanDownloadQualities(
  api: NeteaseOnlineApi,
  params: { trackId: string; cookie?: string },
): Promise<NeteaseTrackQualityOption[]> {
  const options = await fetchNeteaseTrackQualities(api, params);
  // Check metadata only. Never expose or cache the signed URLs in the list.
  for (const option of options) {
    if (!option.downloadable) continue;
    try {
      const result = await resolveNeteaseTrackUrl(
        api,
        { trackId: params.trackId, cookie: params.cookie, level: option.level },
        "download",
      );
      option.downloadable = Boolean(result.url);
    } catch {
      option.downloadable = false;
    }
  }
  return options;
}

export async function fetchNeteaseLyrics(
  api: NeteaseOnlineApi,
  params: { trackId: string; cookie?: string },
): Promise<NeteaseLyricsDTO | null> {
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const primary = api.lyric_new ?? api.lyric;
  let res = await primary({ id: params.trackId, cookie });
  let body = res.body as {
    lrc?: { lyric?: string };
    tlyric?: { lyric?: string };
    romalrc?: { lyric?: string };
    yrc?: { lyric?: string };
  };

  if (!body?.lrc?.lyric && api.lyric_new && primary !== api.lyric) {
    res = await api.lyric({ id: params.trackId, cookie });
    body = res.body as typeof body;
  }

  const lrc = body?.lrc?.lyric?.trim() ?? "";
  if (!lrc) return null;

  return {
    lrc,
    tlyric: body?.tlyric?.lyric?.trim() || undefined,
    romalrc: body?.romalrc?.lyric?.trim() || undefined,
    yrc: body?.yrc?.lyric?.trim() || undefined,
  };
}

const RANK_BY_LEVEL: Record<NeteaseAudioLevel, number> = {
  standard: 1,
  higher: 1.5,
  exhigh: 2,
  lossless: 3,
  hires: 4,
  jyeffect: 5,
  sky: 5,
  dolby: 5,
  vivid: 5,
  jymaster: 5,
};
function rankFromLevel(level: unknown): number | null {
  if (typeof level !== "string") return null;
  const key = level.trim().toLowerCase();
  if (key === "none") return 0;
  const normalized = normalizeNeteaseAudioLevel(key);
  return normalized ? RANK_BY_LEVEL[normalized] : null;
}

function rankFromBitrate(br: unknown): number | null {
  if (typeof br !== "number" || !Number.isFinite(br)) return null;
  if (br <= 0) return 0;
  if (br < 192_000) return 1;
  if (br < 320_000) return 1.5;
  if (br < 999_000) return 2;
  if (br <= 999_000) return 3;
  return 4;
}

interface RawSongQualityFields {
  jyeffect?: unknown;
  sky?: unknown;
  dolby?: unknown;
  vivid?: unknown;
  jymaster?: unknown;
  l?: unknown;
  m?: unknown;
  h?: unknown;
  sq?: unknown;
  hr?: unknown;
}

interface RawPrivilegeFields {
  maxBrLevel?: unknown;
  downloadMaxBrLevel?: unknown;
  dlLevel?: unknown;
  dl?: unknown;
  playMaxBrLevel?: unknown;
  plLevel?: unknown;
  maxbr?: unknown;
  pl?: unknown;
}

export function parseTrackQualityOptions(
  song: RawSongQualityFields | undefined,
  privilege: RawPrivilegeFields | undefined,
  musicDetail?: RawSongQualityFields,
): NeteaseTrackQualityOption[] {
  const maxSongRank =
    rankFromLevel(privilege?.maxBrLevel) ?? rankFromBitrate(privilege?.maxbr) ?? 0;

  const hasHr = Boolean(song?.hr || musicDetail?.hr) || maxSongRank >= 4;
  const hasSq = Boolean(song?.sq || musicDetail?.sq) || maxSongRank >= 3;
  const hasHq = Boolean(song?.h || musicDetail?.h) || maxSongRank >= 2;
  const hasStd =
    Boolean(song?.l || song?.m || musicDetail?.l || musicDetail?.m) ||
    maxSongRank >= 1 ||
    hasHq ||
    hasSq ||
    hasHr;

  const supported: NeteaseAudioLevel[] = [];
  if (hasHr) supported.push("hires");
  if (hasSq) supported.push("lossless");
  if (hasHq) supported.push("exhigh");
  if (song?.m || musicDetail?.m || maxSongRank >= 1.5) supported.push("higher");
  if (hasStd) supported.push("standard");

  const userPlayRank =
    rankFromLevel(privilege?.playMaxBrLevel) ??
    rankFromLevel(privilege?.plLevel) ??
    rankFromBitrate(privilege?.pl) ??
    maxSongRank;

  const downloadMax = rankFromLevel(privilege?.downloadMaxBrLevel);
  const downloadLevel = rankFromLevel(privilege?.dlLevel);
  const bitrateRank = rankFromBitrate(privilege?.dl);
  // Legacy bitrate fields cannot identify spatial mixes or masters.
  const limits = [
    downloadMax,
    downloadLevel,
    bitrateRank === 4 && (downloadMax === 5 || downloadLevel === 5) ? null : bitrateRank,
  ].filter((rank): rank is number => rank !== null);
  const downloadRank = limits.length ? Math.min(...limits) : 0;

  // Spatial mixes and masters are independent variants. Verify each with the URL probe.
  for (const level of ["jyeffect", "sky", "dolby", "vivid", "jymaster"] as const) {
    if (
      maxSongRank === 5 ||
      userPlayRank === 5 ||
      downloadRank === 5 ||
      song?.[level] ||
      musicDetail?.[level]
    )
      supported.unshift(level);
  }
  return supported.map((level) => ({
    downloadable: downloadRank >= RANK_BY_LEVEL[level],
    level,
    playable: userPlayRank >= RANK_BY_LEVEL[level],
  }));
}

export async function fetchNeteaseTrackQualities(
  api: NeteaseOnlineApi,
  params: { trackId: string; cookie?: string },
): Promise<NeteaseTrackQualityOption[]> {
  if (!api.song_detail) return [];
  const cookie = await resolveNeteaseCookie(api, params.cookie);
  const [detailRes, musicRes] = await Promise.allSettled([
    api.song_detail({ ids: params.trackId, cookie }),
    api.song_music_detail
      ? api.song_music_detail({ id: params.trackId, cookie })
      : Promise.resolve(null),
  ]);

  if (detailRes.status !== "fulfilled") return [];
  const detailBody = detailRes.value.body as {
    songs?: Array<RawSongQualityFields & { id?: number | string }>;
    privileges?: Array<RawPrivilegeFields & { id?: number | string }>;
  };
  const song =
    detailBody.songs?.find((item) => String(item.id) === params.trackId) ?? detailBody.songs?.[0];
  const privilege =
    detailBody.privileges?.find((item) => String(item.id) === params.trackId) ??
    detailBody.privileges?.[0];

  const musicDetail =
    musicRes.status === "fulfilled" && musicRes.value
      ? ((musicRes.value.body as { data?: RawSongQualityFields })?.data ?? undefined)
      : undefined;

  return parseTrackQualityOptions(song, privilege, musicDetail);
}
