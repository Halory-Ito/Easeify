import { readSongInfo } from "@/lib/scraper/track-info";
import {
  pickBestCandidate,
  scoreAlbumCandidate,
  scoreArtistCandidate,
  scoreTrackCandidate,
} from "@/lib/scraper/matcher";
import type {
  AlbumScrapeQuery,
  ArtistScrapeQuery,
  MetadataScraperAdapter,
  ScrapedAlbumProfile,
  ScrapedArtistIntroduction,
  ScrapedArtistProfile,
  ScrapedLyrics,
  ScrapedTrackMatch,
  TrackScrapeQuery,
} from "@/lib/scraper/types";

export interface NeteaseScraperApiResponse<T = Record<string, unknown>> {
  status: number;
  body: T & { code?: number; message?: string };
  cookie?: string[];
}

export type NeteaseScraperApiFn = (
  params?: Record<string, unknown>,
) => Promise<NeteaseScraperApiResponse>;

export interface NeteaseScraperApiModule {
  song_detail: NeteaseScraperApiFn;
  song_wiki_summary: NeteaseScraperApiFn;
  cloudsearch: NeteaseScraperApiFn;
  artist_detail: NeteaseScraperApiFn;
  artist_desc: NeteaseScraperApiFn;
  album: NeteaseScraperApiFn;
  lyric: NeteaseScraperApiFn;
  lyric_new?: NeteaseScraperApiFn;
  register_anonimous?: NeteaseScraperApiFn;
}

interface RawNeteaseArtistRef {
  id?: number | string;
  name?: string;
  alias?: string[];
  tns?: string[];
  trans?: string;
  picUrl?: string;
  img1v1Url?: string;
  musicSize?: number;
  albumSize?: number;
}

interface RawNeteaseAlbumRef {
  id?: number | string;
  name?: string;
  picUrl?: string;
  artist?: RawNeteaseArtistRef;
  artists?: RawNeteaseArtistRef[];
  description?: string;
  company?: string;
  subType?: string;
  publishTime?: number;
  size?: number;
}

interface RawNeteaseSong {
  alia?: string[];
  alias?: string[];
  tns?: string[];
  transNames?: string[];
  publishTime?: number;
  id?: number | string;
  name?: string;
  ar?: RawNeteaseArtistRef[];
  artists?: RawNeteaseArtistRef[];
  al?: RawNeteaseAlbumRef;
  album?: RawNeteaseAlbumRef;
  dt?: number;
  duration?: number;
}

const ANON_COOKIE_TTL_MS = 1000 * 60 * 60 * 12;

function toHttpsUrl(url?: string): string | undefined {
  if (!url || typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("http://")) {
    return `https://${trimmed.slice("http://".length)}`;
  }
  return trimmed;
}

function extractArtistNames(song: RawNeteaseSong): string[] {
  const list = song.ar ?? song.artists ?? [];
  return list.map((item) => item.name?.trim() ?? "").filter((name) => name.length > 0);
}

function extractAlbumArtists(album: RawNeteaseAlbumRef): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  const add = (raw?: string) => {
    const name = raw?.trim();
    if (!name || seen.has(name)) return;
    seen.add(name);
    names.push(name);
  };

  for (const artist of album.artists ?? []) {
    add(artist.name);
  }
  add(album.artist?.name);
  return names;
}

function collectArtistAliases(artist: RawNeteaseArtistRef): string[] {
  const aliases = new Set<string>();
  for (const item of artist.alias ?? []) {
    if (item?.trim()) aliases.add(item.trim());
  }
  for (const item of artist.tns ?? []) {
    if (item?.trim()) aliases.add(item.trim());
  }
  if (artist.trans?.trim()) {
    aliases.add(artist.trans.trim());
  }
  return Array.from(aliases);
}

export function createNeteaseScraperAdapter(
  getNeteaseApi: () => NeteaseScraperApiModule,
): MetadataScraperAdapter {
  let cachedAnonCookie: { value: string; expiresAt: number } | null = null;

  async function resolveCookie(userCookie?: string): Promise<string | undefined> {
    const cleaned = userCookie?.trim();
    if (cleaned) return cleaned;

    const now = Date.now();
    if (cachedAnonCookie && cachedAnonCookie.expiresAt > now) {
      return cachedAnonCookie.value;
    }

    const api = getNeteaseApi();
    if (!api.register_anonimous) return undefined;

    try {
      const res = await api.register_anonimous({});
      const rawCookie =
        typeof res.body?.cookie === "string"
          ? res.body.cookie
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
      // Proceed without cookie if anonymous registration fails
    }
    return undefined;
  }

  async function searchSongsRaw(
    keywords: string,
    limit: number,
    cookie?: string,
  ): Promise<RawNeteaseSong[]> {
    const api = getNeteaseApi();
    const res = await api.cloudsearch({
      keywords,
      type: 1,
      limit,
      offset: 0,
      cookie,
    });

    const body = res.body as {
      code?: number;
      result?: { songs?: RawNeteaseSong[] };
    };
    return Array.isArray(body?.result?.songs) ? body.result.songs : [];
  }

  async function searchArtistsRaw(
    keywords: string,
    cookie?: string,
  ): Promise<RawNeteaseArtistRef[]> {
    const api = getNeteaseApi();
    const res = await api.cloudsearch({
      keywords,
      type: 100,
      limit: 8,
      offset: 0,
      cookie,
    });

    const body = res.body as {
      code?: number;
      result?: { artists?: RawNeteaseArtistRef[] };
    };
    return Array.isArray(body?.result?.artists) ? body.result.artists : [];
  }

  async function searchAlbumsRaw(keywords: string, cookie?: string): Promise<RawNeteaseAlbumRef[]> {
    const api = getNeteaseApi();
    const res = await api.cloudsearch({
      keywords,
      type: 10,
      limit: 10,
      offset: 0,
      cookie,
    });

    const body = res.body as {
      code?: number;
      result?: { albums?: RawNeteaseAlbumRef[] };
    };
    return Array.isArray(body?.result?.albums) ? body.result.albums : [];
  }

  return {
    id: "netease",
    name: "网易云音乐",
    description: "通过网易云音乐资料库刮削曲目、歌词、艺术家与专辑信息",

    async searchTracks(
      query: TrackScrapeQuery,
      options?: { cookie?: string },
    ): Promise<ScrapedTrackMatch[]> {
      const title = query.title.trim();
      if (!title) return [];

      const limit = Math.max(1, Math.min(query.limit ?? 8, 20));
      const cookie = await resolveCookie(options?.cookie);
      const primaryArtist = query.artists?.find((a) => a.trim().length > 0)?.trim();
      const combinedKeywords = primaryArtist ? `${title} ${primaryArtist}` : title;

      let rawSongs = await searchSongsRaw(combinedKeywords, limit, cookie);
      if (rawSongs.length === 0 && primaryArtist) {
        rawSongs = await searchSongsRaw(title, limit, cookie);
      }

      const matches: ScrapedTrackMatch[] = [];
      for (const song of rawSongs) {
        if (song.id === undefined || !song.name) continue;
        const artists = extractArtistNames(song);
        const albumRef = song.al ?? song.album;
        const album = albumRef?.name?.trim() || "未知专辑";
        const durationMs = typeof song.dt === "number" ? song.dt : (song.duration ?? 0);
        const durationSec = durationMs > 0 ? Math.round(durationMs / 1000) : 0;

        const score = scoreTrackCandidate(query, {
          title: song.name,
          artists,
          album,
          durationSec,
        });

        matches.push({
          provider: "netease",
          providerId: String(song.id),
          title: song.name.trim(),
          artists,
          album,
          albumId: albumRef?.id !== undefined ? String(albumRef.id) : undefined,
          coverUrl: toHttpsUrl(albumRef?.picUrl),
          durationSec,
          score,
        });
      }

      return matches.sort((a, b) => b.score - a.score);
    },

    async getTrackDetail(id, options) {
      const api = getNeteaseApi();
      const cookie = await resolveCookie(options?.cookie);
      const { body } = await api.song_detail({ ids: id, cookie });
      const song = (body as { songs?: RawNeteaseSong[] }).songs?.find(
        (item) => String(item.id) === id,
      );
      if (!song?.name) return null;
      const album = song.al ?? song.album;
      const wiki = await api.song_wiki_summary({ id, cookie }).catch(() => null);
      const publishTime = song.publishTime || album?.publishTime;
      return {
        provider: "netease",
        providerId: id,
        title: song.name,
        artists: extractArtistNames(song),
        album: album?.name ?? "",
        albumId: album?.id == null ? undefined : String(album.id),
        durationSec: Math.round((song.dt ?? song.duration ?? 0) / 1000),
        score: 100,
        coverUrl: toHttpsUrl(album?.picUrl),
        aliases: song.alia ?? song.alias ?? [],
        translations: song.tns ?? song.transNames ?? [],
        publishTime: publishTime && publishTime > 0 ? publishTime : undefined,
        ...readSongInfo(wiki?.body),
      };
    },

    async getTrackLyrics(
      providerTrackId: string,
      options?: { cookie?: string },
    ): Promise<ScrapedLyrics | null> {
      const id = providerTrackId.trim();
      if (!id) return null;

      const api = getNeteaseApi();
      const cookie = await resolveCookie(options?.cookie);
      const lyricEndpoint = api.lyric_new ?? api.lyric;

      let res = await lyricEndpoint({ id, cookie });
      let body = res.body as {
        lrc?: { lyric?: string };
        tlyric?: { lyric?: string };
        romalrc?: { lyric?: string };
        yrc?: { lyric?: string };
      };

      if (!body?.lrc?.lyric && api.lyric_new && lyricEndpoint !== api.lyric) {
        res = await api.lyric({ id, cookie });
        body = res.body as typeof body;
      }

      const lrc = body?.lrc?.lyric?.trim() ?? "";
      if (!lrc) return null;

      return {
        provider: "netease",
        providerTrackId: id,
        lrc,
        tlyric: body?.tlyric?.lyric?.trim() || undefined,
        romalrc: body?.romalrc?.lyric?.trim() || undefined,
        yrc: body?.yrc?.lyric?.trim() || undefined,
      };
    },

    async scrapeArtist(
      query: ArtistScrapeQuery,
      options?: { cookie?: string },
    ): Promise<ScrapedArtistProfile | null> {
      const name = query.name.trim();
      if (!name) return null;

      const cookie = await resolveCookie(options?.cookie);
      const candidates = await searchArtistsRaw(name, cookie);
      if (candidates.length === 0) return null;

      const picked = pickBestCandidate(
        candidates,
        (artist) => scoreArtistCandidate(name, artist.name ?? "", collectArtistAliases(artist)),
        35,
      );
      if (!picked || picked.item.id === undefined) return null;

      const artistSummary = picked.item;
      const artistId = String(artistSummary.id);
      const api = getNeteaseApi();

      const [detailRes, descRes] = await Promise.allSettled([
        api.artist_detail({ id: artistId, cookie }),
        api.artist_desc({ id: artistId, cookie }),
      ]);

      const detailData =
        detailRes.status === "fulfilled"
          ? (
              detailRes.value.body as {
                data?: {
                  artist?: {
                    name?: string;
                    alias?: string[];
                    transNames?: string[];
                    avatar?: string;
                    cover?: string;
                    briefDesc?: string;
                    musicSize?: number;
                    albumSize?: number;
                  };
                };
              }
            )?.data?.artist
          : undefined;

      const descData =
        descRes.status === "fulfilled"
          ? (descRes.value.body as {
              briefDesc?: string;
              introduction?: Array<{ ti?: string; txt?: string }>;
            })
          : undefined;

      const aliases = new Set<string>(collectArtistAliases(artistSummary));
      for (const alias of detailData?.alias ?? []) {
        if (alias?.trim()) aliases.add(alias.trim());
      }
      for (const trans of detailData?.transNames ?? []) {
        if (trans?.trim()) aliases.add(trans.trim());
      }

      const introduction: ScrapedArtistIntroduction[] = (descData?.introduction ?? [])
        .filter((item) => Boolean(item.ti?.trim() && item.txt?.trim()))
        .map((item) => ({
          title: item.ti?.trim() ?? "",
          content: item.txt?.trim() ?? "",
        }));

      const briefDesc = detailData?.briefDesc?.trim() || descData?.briefDesc?.trim() || undefined;

      const avatarUrl = toHttpsUrl(
        detailData?.avatar ?? artistSummary.picUrl ?? artistSummary.img1v1Url,
      );
      const coverUrl = toHttpsUrl(detailData?.cover ?? artistSummary.picUrl);

      return {
        provider: "netease",
        providerId: artistId,
        name: detailData?.name?.trim() || artistSummary.name?.trim() || name,
        aliases: Array.from(aliases),
        avatarUrl,
        coverUrl,
        briefDesc,
        introduction,
        musicCount: detailData?.musicSize ?? artistSummary.musicSize,
        albumCount: detailData?.albumSize ?? artistSummary.albumSize,
        scrapedAt: Date.now(),
      };
    },

    async scrapeAlbum(
      query: AlbumScrapeQuery,
      options?: { cookie?: string },
    ): Promise<ScrapedAlbumProfile | null> {
      const name = query.name.trim();
      if (!name) return null;

      const cookie = await resolveCookie(options?.cookie);
      const artistHint = query.artist?.trim();
      const keywords = artistHint ? `${name} ${artistHint}` : name;

      let candidates = await searchAlbumsRaw(keywords, cookie);
      if (candidates.length === 0 && artistHint) {
        candidates = await searchAlbumsRaw(name, cookie);
      }
      if (candidates.length === 0) return null;

      const picked = pickBestCandidate(
        candidates,
        (album) => scoreAlbumCandidate(query, album.name ?? "", extractAlbumArtists(album)),
        35,
      );
      if (!picked || picked.item.id === undefined) return null;

      const albumSummary = picked.item;
      const albumId = String(albumSummary.id);
      const api = getNeteaseApi();

      const res = await api.album({ id: albumId, cookie });
      const body = res.body as { album?: RawNeteaseAlbumRef; songs?: RawNeteaseSong[] };
      const merged = body.album ?? albumSummary;
      const songs = body.songs?.flatMap((song) =>
        song.id != null && song.name
          ? [
              {
                providerId: String(song.id),
                title: song.name,
                artists: extractArtistNames(song),
                durationSec: Math.round((song.dt ?? song.duration ?? 0) / 1000),
              },
            ]
          : [],
      );
      if (!songs?.length) throw new Error("未获取到专辑曲目");
      const artists = extractAlbumArtists(merged);

      return {
        provider: "netease",
        providerId: albumId,
        name: merged.name?.trim() || albumSummary.name?.trim() || name,
        artists: artists.length > 0 ? artists : extractAlbumArtists(albumSummary),
        coverUrl: toHttpsUrl(merged.picUrl ?? albumSummary.picUrl),
        description: merged.description?.trim() || undefined,
        company: merged.company?.trim() || undefined,
        subType: merged.subType?.trim() || undefined,
        publishTime:
          typeof merged.publishTime === "number" && merged.publishTime > 0
            ? merged.publishTime
            : undefined,
        songs,
        trackCount: typeof merged.size === "number" ? merged.size : albumSummary.size,
        scrapedAt: Date.now(),
      };
    },
  };
}
