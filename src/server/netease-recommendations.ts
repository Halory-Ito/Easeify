import type { NeteaseTrackDTO } from "./netease";
import { z } from "zod";

const songSchema = z.object({
  id: z.coerce.string().regex(/^[1-9]\d*$/),
  name: z.string().trim().min(1),
  ar: z.array(z.object({ name: z.string() })).catch([]),
  al: z.object({ name: z.string().catch(""), picUrl: z.string().optional() }).optional(),
  dt: z.number().nonnegative().catch(0),
});

export function recommendationTracks(raw: unknown): NeteaseTrackDTO[] | null {
  if (!Array.isArray(raw)) return null;
  const tracks: NeteaseTrackDTO[] = [];
  for (const item of raw) {
    const result = songSchema.safeParse(item);
    if (!result.success) continue;
    const { id, name, ar, al, dt } = result.data;
    const cover = al?.picUrl?.replace(/^http:/, "https:");
    tracks.push({
      id,
      title: name,
      artists: ar.map((artist) => artist.name).filter(Boolean),
      album: al?.name ?? "",
      durationSec: Math.round(dt / 1000),
      coverUrl: cover && /^https:\/\/[\w.-]+\.music\.126\.net\//i.test(cover) ? cover : undefined,
    });
  }
  return raw.length && !tracks.length ? null : tracks;
}

type Response = {
  body: {
    code: number;
    account?: { id: number };
    songs?: unknown;
    data?: { dailySongs?: unknown };
  };
};
type Request = (params: { cookie: string; id?: number }) => Promise<Response>;
interface RecommendationApi {
  user_account: Request;
  playlist_track_all: Request;
  recommend_songs: Request;
}

export async function loadRecommendations(api: RecommendationApi, cookie: string) {
  const { body } = await api.user_account({ cookie });
  if (!body.account?.id || body.code !== 200) return null;
  const [radar, daily] = await Promise.allSettled([
    api.playlist_track_all({ cookie, id: 3136952023 }),
    api.recommend_songs({ cookie }),
  ]);
  return {
    radar:
      radar.status === "fulfilled" && radar.value.body.code === 200
        ? recommendationTracks(radar.value.body.songs)
        : null,
    daily:
      daily.status === "fulfilled" && daily.value.body.code === 200
        ? recommendationTracks(daily.value.body.data?.dailySongs)
        : null,
  };
}
