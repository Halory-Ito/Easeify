import { z } from "zod";
import type { NeteaseAudioLevel, NeteaseTrackUrlResult } from "./types";
import { toSafeHttpsAudioUrl } from "./online";

export const cloudFileFields = z.object({
  fileName: z.string().nullish(),
  bitrate: z.coerce.number().catch(0),
  fileSize: z.coerce.number().catch(0),
});
export function cloudFileInfo(row: z.output<typeof cloudFileFields>) {
  const ext = row.fileName?.match(
    /\.(mp3|flac|m4a|aac|wav|ape|ogg|opus|alac|aiff|wv|dsf|dff)$/i,
  )?.[1];
  const format = ext?.toUpperCase();
  const bitrateKbps =
    row.bitrate > 0
      ? Math.round(row.bitrate >= 10000 ? row.bitrate / 1000 : row.bitrate)
      : undefined;
  const lossless =
    !!format && ["FLAC", "WAV", "APE", "ALAC", "AIFF", "WV", "DSF", "DFF"].includes(format);
  const level: NeteaseAudioLevel = lossless
    ? "lossless"
    : (bitrateKbps ?? 0) >= 256
      ? "exhigh"
      : (bitrateKbps ?? 0) >= 192
        ? "higher"
        : "standard";
  return { level, format, bitrateKbps, size: row.fileSize > 0 ? row.fileSize : undefined };
}
export type CloudFile = ReturnType<typeof cloudFileInfo>;
interface CloudApi {
  user_cloud_detail(params: { id: string; cookie: string }): Promise<{ body: unknown }>;
  song_cloud_download(params: { id: string; cookie: string }): Promise<{ body: unknown }>;
}
type Request = { trackId: string; cookie?: string };
const detail = z.object({
  code: z.literal(200),
  data: z.array(cloudFileFields.extend({ songId: z.coerce.string() })),
});
export async function getCloudFile(api: CloudApi, { trackId, cookie }: Request) {
  if (!cookie || !api.user_cloud_detail) return;
  const result = detail.safeParse((await api.user_cloud_detail({ id: trackId, cookie })).body);
  const row = result.data?.data.find((item) => item.songId === trackId);
  return row ? cloudFileInfo(row) : undefined;
}

const link = z.object({ url: z.string(), freeTrialInfo: z.nullish(z.never()) });
const download = z.object({
  code: z.literal(200),
  data: z.union([link, z.string(), z.array(link)]).optional(),
  url: z.string().optional(),
  freeTrialInfo: z.nullish(z.never()),
});
export async function resolveCloudDownload(
  api: CloudApi,
  params: Request,
): Promise<NeteaseTrackUrlResult> {
  const file = await getCloudFile(api, params);
  if (!file || !params.cookie) return { url: null };
  const result = download.safeParse(
    (await api.song_cloud_download({ id: params.trackId, cookie: params.cookie })).body,
  );
  const data = result.data?.data;
  const raw =
    typeof data === "string"
      ? data
      : Array.isArray(data)
        ? data[0]?.url
        : (data?.url ?? result.data?.url);
  const url = toSafeHttpsAudioUrl(raw);
  if (!url || !/(^|\.)(126\.net|music\.163\.com)$/.test(new URL(url).hostname))
    return { url: null };
  return { ...file, url };
}
