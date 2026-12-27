import { cloudFileFields, cloudFileInfo } from "./cloud";
import { z } from "zod";
import { recommendationTracks } from "./recommendations";
import type { NeteaseMusicCloudPage, NeteasePlaylistDTO, NeteaseUserPlaylistsPage } from "./types";

export interface UserApi {
  user_account(params: { cookie: string }): Promise<{ body: unknown }>;
  user_playlist(params: {
    cookie: string;
    uid: string;
    limit: number;
    offset: number;
  }): Promise<{ body: unknown }>;
}

const userId = z.coerce.string().regex(/^[1-9]\d*$/);
const cloudPage = z.object({
  code: z.literal(200),
  count: z.number().optional(),
  hasMore: z.boolean().optional(),
  data: z.array(
    cloudFileFields.extend({
      songId: userId.optional(),
      songName: z.string().nullish(),

      artist: z.string().nullish(),
      album: z.string().nullish(),
      simpleSong: z.unknown().optional(),
    }),
  ),
});

export async function loadMusicCloud(
  api: Pick<UserApi, "user_account"> & {
    user_cloud(params: {
      cookie: string;
      limit: number;
      offset: number;
    }): Promise<{ body: unknown }>;
  },
  cookie: string,
  offset: number,
): Promise<NeteaseMusicCloudPage | null> {
  const account = z
    .object({ code: z.literal(200), account: z.object({ id: userId }) })
    .safeParse((await api.user_account({ cookie })).body);
  if (!account.success) return null;
  const limit = 50;
  const page = cloudPage.parse((await api.user_cloud({ cookie, offset, limit })).body);
  const end = offset + page.data.length;
  const tracks = page.data.flatMap((row) => {
    const song = recommendationTracks([row.simpleSong])?.[0];
    const id = row.songId ?? song?.id;
    const title = song?.title || row.songName || row.fileName;
    if (!id || !title) return [];
    return [
      {
        id,
        cloudFile: cloudFileInfo(row),
        title,
        artists: song?.artists.length ? song.artists : row.artist ? [row.artist] : [],
        album: song?.album || row.album || "",
        coverUrl: song?.coverUrl,
        durationSec: song?.durationSec ?? 0,
      },
    ];
  });
  return {
    uid: account.data.account.id,
    tracks,
    next:
      page.data.length &&
      (page.hasMore ?? (page.count !== undefined ? end < page.count : page.data.length === limit))
        ? end
        : null,
  };
}

const userPage = z.object({
  code: z.literal(200),
  more: z.boolean().optional(),
  playlist: z.array(
    z.object({
      id: userId,
      name: z.string(),
      userId: userId.optional(),
      subscribed: z.boolean().optional(),
      trackCount: z.number().nonnegative(),
      coverImgUrl: z.string().nullish(),
    }),
  ),
});

export async function loadUserPlaylists(
  api: UserApi,
  cookie: string,
  offset: number,
): Promise<NeteaseUserPlaylistsPage | null> {
  const account = z
    .object({ code: z.literal(200), account: z.object({ id: userId }) })
    .safeParse((await api.user_account({ cookie })).body);
  if (!account.success) return null;
  const uid = account.data.account.id;
  const limit = 50;
  const page = userPage.parse((await api.user_playlist({ uid, cookie, offset, limit })).body);
  return {
    items: page.playlist.map((item) => {
      const cover = item.coverImgUrl?.replace(/^http:/, "https:");
      return {
        id: item.id,
        name: item.name,
        count: item.trackCount,
        collected: item.userId ? item.userId !== uid : !!item.subscribed,
        cover: cover && /^https:\/\/[\w.-]+\.music\.126\.net\//i.test(cover) ? cover : undefined,
      };
    }),
    next:
      page.playlist.length && (page.more ?? page.playlist.length === limit)
        ? offset + page.playlist.length
        : null,
  };
}

export interface PlaylistApi {
  playlist_detail(params: { id: string; cookie?: string }): Promise<{ body: unknown }>;
  song_detail(params: {
    ids: string;
    cookie?: string;
  }): Promise<{ body: { code: number; songs?: unknown } }>;
}

const detailSchema = z.object({
  code: z.literal(200),
  playlist: z.object({
    name: z.string().trim().min(1),
    description: z.string().nullish(),
    coverImgUrl: z.string().nullish(),
    trackCount: z.number().optional(),
    trackIds: z.array(z.object({ id: z.coerce.string().regex(/^[1-9]\d*$/) })),
    tracks: z.array(z.unknown()).nullish(),
  }),
});

export async function loadPlaylist(
  api: PlaylistApi,
  id: string,
  cookie?: string,
): Promise<NeteasePlaylistDTO | null> {
  const result = detailSchema.safeParse((await api.playlist_detail({ id, cookie })).body);
  if (!result.success) return null;
  const list = result.data.playlist;
  if (list.trackCount && list.trackCount > list.trackIds.length) return null;
  const ids = [...new Set(list.trackIds.map((item) => item.id))];
  const tracks = new Map(
    (recommendationTracks(list.tracks) ?? []).map((track) => [track.id, track]),
  );
  const missing = ids.filter((key) => !tracks.has(key));
  for (let i = 0; i < missing.length; i += 500) {
    const { body } = await api.song_detail({ ids: missing.slice(i, i + 500).join(","), cookie });
    if (body.code !== 200) return null;
    for (const track of recommendationTracks(body.songs) ?? []) tracks.set(track.id, track);
  }
  if (ids.some((key) => !tracks.has(key))) return null;
  const cover = list.coverImgUrl?.replace(/^http:/, "https:");
  return {
    id,
    name: list.name,
    description: list.description ?? undefined,
    coverUrl: cover && /^https:\/\/[\w.-]+\.music\.126\.net\//i.test(cover) ? cover : undefined,
    tracks: ids.map((key) => tracks.get(key)!),
  };
}
