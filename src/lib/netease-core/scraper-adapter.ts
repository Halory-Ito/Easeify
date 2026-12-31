import { readSongInfo } from "@/lib/scraper/track-info";
import {
  isMeaningfulAlbum,
  isMeaningfulArtist,
  pickBestCandidate,
  scoreAlbumCandidate,
  scoreArtistCandidate,
  scoreArtistListSimilarity,
  scoreTitleWithAliases,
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
  artist_album?: NeteaseScraperApiFn;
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

  async function fetchArtistAlbumsRaw(
    artistId: string,
    cookie?: string,
  ): Promise<{ albums: RawNeteaseAlbumRef[]; more: boolean }> {
    const api = getNeteaseApi();
    if (!api.artist_album) return { albums: [], more: false };
    try {
      const res = await api.artist_album({
        id: artistId,
        limit: 50,
        offset: 0,
        cookie,
      });
      const body = res.body as {
        code?: number;
        hotAlbums?: RawNeteaseAlbumRef[];
        more?: boolean;
      };
      return {
        albums: Array.isArray(body?.hotAlbums) ? body.hotAlbums : [],
        more: Boolean(body?.more),
      };
    } catch {
      return { albums: [], more: false };
    }
  }

  function albumHasArtistId(album: RawNeteaseAlbumRef, artistId: string): boolean {
    if (album.artist?.id !== undefined && String(album.artist.id) === artistId) return true;
    return (album.artists ?? []).some(
      (artist) => artist.id !== undefined && String(artist.id) === artistId,
    );
  }

  function toScoredTrackMatch(
    song: RawNeteaseSong,
    query: TrackScrapeQuery,
    fallbackAlbum?: RawNeteaseAlbumRef,
  ): { match: ScrapedTrackMatch; titleSim: number } | null {
    if (song.id === undefined || !song.name) return null;
    const artists = extractArtistNames(song);
    const albumRef = song.al ?? song.album ?? fallbackAlbum;
    const album = albumRef?.name?.trim() || fallbackAlbum?.name?.trim() || "未知专辑";
    const durationMs = typeof song.dt === "number" ? song.dt : (song.duration ?? 0);
    const durationSec = durationMs > 0 ? Math.round(durationMs / 1000) : 0;
    const aliases = song.alia ?? song.alias ?? [];
    const translations = song.tns ?? song.transNames ?? [];
    const titleSim = scoreTitleWithAliases(query.title, song.name, [...aliases, ...translations]);

    const score = scoreTrackCandidate(query, {
      title: song.name,
      artists,
      album,
      durationSec,
      aliases,
      translations,
    });

    return {
      titleSim,
      match: {
        provider: "netease",
        providerId: String(song.id),
        title: song.name.trim(),
        artists,
        album,
        albumId:
          albumRef?.id !== undefined
            ? String(albumRef.id)
            : fallbackAlbum?.id !== undefined
              ? String(fallbackAlbum.id)
              : undefined,
        coverUrl: toHttpsUrl(albumRef?.picUrl ?? fallbackAlbum?.picUrl),
        durationSec,
        aliases,
        translations,
        score,
      },
    };
  }

  async function matchTrackInAlbum(
    albumSummary: RawNeteaseAlbumRef,
    query: TrackScrapeQuery,
    minScore: number,
    cookie?: string,
  ): Promise<ScrapedTrackMatch | null> {
    if (albumSummary.id === undefined) return null;
    const api = getNeteaseApi();
    try {
      const res = await api.album({ id: String(albumSummary.id), cookie });
      const body = res.body as { album?: RawNeteaseAlbumRef; songs?: RawNeteaseSong[] };
      const albumMeta = body.album ?? albumSummary;
      const songs = Array.isArray(body.songs) ? body.songs : [];
      if (songs.length === 0) return null;

      let best: ScrapedTrackMatch | null = null;
      for (const song of songs) {
        const scored = toScoredTrackMatch(song, query, albumMeta);
        if (!scored || scored.titleSim < 0.45 || scored.match.score < minScore) continue;
        if (!best || scored.match.score > best.score) {
          best = scored.match;
        }
      }
      return best;
    } catch {
      return null;
    }
  }

  async function loadDetailedMatch(
    candidate: ScrapedTrackMatch,
    cookie?: string,
  ): Promise<ScrapedTrackMatch> {
    const detail = await getTrackDetailById(candidate.providerId, cookie).catch(() => null);
    return detail ? { ...detail, score: candidate.score } : candidate;
  }

  async function getTrackDetailById(
    id: string,
    cookie?: string,
  ): Promise<ScrapedTrackMatch | null> {
    const api = getNeteaseApi();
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
      const primaryArtist = query.artists?.find((a) => isMeaningfulArtist(a))?.trim();
      const albumHint = isMeaningfulAlbum(query.album) ? query.album?.trim() : undefined;
      const combinedKeywords = primaryArtist
        ? `${title} ${primaryArtist}`
        : albumHint
          ? `${title} ${albumHint}`
          : title;

      let rawSongs = await searchSongsRaw(combinedKeywords, limit, cookie);
      if (rawSongs.length === 0 && combinedKeywords !== title) {
        rawSongs = await searchSongsRaw(title, limit, cookie);
      }

      const matches: ScrapedTrackMatch[] = [];
      for (const song of rawSongs) {
        const scored = toScoredTrackMatch(song, query);
        if (scored) matches.push(scored.match);
      }

      return matches.sort((a, b) => b.score - a.score);
    },

    async matchTrack(
      query: TrackScrapeQuery,
      options?: { cookie?: string },
    ): Promise<ScrapedTrackMatch | null> {
      const title = query.title.trim();
      if (!title) return null;

      const cookie = await resolveCookie(options?.cookie);
      const meaningfulArtists = (query.artists ?? [])
        .map((artist) => artist.trim())
        .filter((artist) => isMeaningfulArtist(artist));
      const primaryArtist = meaningfulArtists[0];
      const meaningfulAlbum = isMeaningfulAlbum(query.album) ? query.album?.trim() : undefined;
      const checkedAlbumIds = new Set<string>();

      // Stage 1: Artist -> Album -> Track
      if (meaningfulArtists.length > 0 && meaningfulAlbum) {
        const matchedArtists: Array<{ id: string; name: string; score: number }> = [];
        const seenArtistIds = new Set<string>();

        for (const artistName of meaningfulArtists.slice(0, 2)) {
          const artistCandidates = await searchArtistsRaw(artistName, cookie);
          const ranked = artistCandidates
            .filter((artist) => artist.id !== undefined)
            .map((artist) => ({
              id: String(artist.id),
              name: artist.name?.trim() || artistName,
              score: scoreArtistCandidate(
                artistName,
                artist.name ?? "",
                collectArtistAliases(artist),
              ),
            }))
            .filter((item) => item.score >= 60)
            .sort((a, b) => b.score - a.score);

          for (const candidate of ranked.slice(0, 2)) {
            if (seenArtistIds.has(candidate.id)) continue;
            seenArtistIds.add(candidate.id);
            matchedArtists.push(candidate);
          }
          if (matchedArtists.some((item) => item.score >= 90)) break;
        }

        const artistAlbums: Array<{ album: RawNeteaseAlbumRef; score: number }> = [];
        const seenCandidateAlbumIds = new Set<string>();

        for (const artist of matchedArtists.slice(0, 2)) {
          const { albums, more } = await fetchArtistAlbumsRaw(artist.id, cookie);
          let hasStrongAlbumMatch = false;

          for (const album of albums) {
            if (album.id === undefined) continue;
            const id = String(album.id);
            if (seenCandidateAlbumIds.has(id)) continue;
            const baseScore = scoreAlbumCandidate(
              { name: meaningfulAlbum, artist: artist.name },
              album.name ?? "",
              extractAlbumArtists(album),
            );
            const score = albumHasArtistId(album, artist.id)
              ? Math.min(100, baseScore + 4)
              : baseScore;
            if (score >= 75) hasStrongAlbumMatch = true;
            if (score >= 55) {
              seenCandidateAlbumIds.add(id);
              artistAlbums.push({ album, score });
            }
          }

          if (!hasStrongAlbumMatch && (more || albums.length === 0)) {
            const searched = await searchAlbumsRaw(`${meaningfulAlbum} ${artist.name}`, cookie);
            for (const album of searched) {
              if (album.id === undefined) continue;
              const id = String(album.id);
              if (seenCandidateAlbumIds.has(id)) continue;
              const albumArtists = extractAlbumArtists(album);
              const belongsToArtist =
                albumHasArtistId(album, artist.id) ||
                scoreArtistListSimilarity([artist.name], albumArtists) >= 0.7;
              if (!belongsToArtist) continue;
              const score = scoreAlbumCandidate(
                { name: meaningfulAlbum, artist: artist.name },
                album.name ?? "",
                albumArtists,
              );
              if (score >= 55) {
                seenCandidateAlbumIds.add(id);
                artistAlbums.push({ album, score });
              }
            }
          }
        }

        artistAlbums.sort((a, b) => b.score - a.score);
        for (const { album } of artistAlbums.slice(0, 2)) {
          const albumId = String(album.id);
          checkedAlbumIds.add(albumId);
          const matched = await matchTrackInAlbum(album, query, 50, cookie);
          if (matched) {
            return loadDetailedMatch(matched, cookie);
          }
        }
      }

      // Stage 2: Album -> Track (fallback for compilations / OSTs / missing artist)
      if (meaningfulAlbum) {
        const keywords = primaryArtist ? `${meaningfulAlbum} ${primaryArtist}` : meaningfulAlbum;
        let albumCandidates = await searchAlbumsRaw(keywords, cookie);
        if (albumCandidates.length === 0 && primaryArtist) {
          albumCandidates = await searchAlbumsRaw(meaningfulAlbum, cookie);
        }

        const rankedAlbums = albumCandidates
          .filter((album) => album.id !== undefined && !checkedAlbumIds.has(String(album.id)))
          .map((album) => ({
            album,
            score: scoreAlbumCandidate(
              { name: meaningfulAlbum, artist: primaryArtist },
              album.name ?? "",
              extractAlbumArtists(album),
            ),
          }))
          .filter((item) => item.score >= 60)
          .sort((a, b) => b.score - a.score);

        for (const { album } of rankedAlbums.slice(0, 2)) {
          const matched = await matchTrackInAlbum(album, query, 55, cookie);
          if (matched) {
            return loadDetailedMatch(matched, cookie);
          }
        }
      }

      // Stage 3: Track search fallback
      const candidates = await this.searchTracks({ ...query, limit: 8 }, { cookie });
      const best = candidates.find((item) => item.score >= 35);
      if (!best) return null;
      return loadDetailedMatch(best, cookie);
    },

    async getTrackDetail(id, options) {
      const cookie = await resolveCookie(options?.cookie);
      return getTrackDetailById(id, cookie);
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
