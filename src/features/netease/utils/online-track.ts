import { ONLINE_QUALITY_META } from "@/features/netease/utils/audio-levels";
import { normalizeNeteaseAudioLevel } from "@/lib/netease-core/types";
import type { AudioQuality, Track } from "@/lib/db/db";
import type { NeteaseAudioLevel, NeteaseTrackDTO, NeteaseTrackUrlResult } from "@/lib/netease";

export function resolveOnlineAudioLevel(meta: NeteaseTrackUrlResult): NeteaseAudioLevel | null {
  if (!meta.url) return null;
  const level = normalizeNeteaseAudioLevel(meta.level);
  const format = meta.format?.toUpperCase();
  const lossy = format === "MP3" || format === "AAC" || format === "OGG" || format === "OPUS";
  if (level && !(lossy && (level === "lossless" || level === "hires"))) return level;
  if (format === "FLAC" || format === "ALAC" || format === "WAV") return "lossless";
  const bitrate = meta.bitrateKbps;
  if (!bitrate || bitrate <= 0) return null;
  return bitrate >= 256 ? "exhigh" : bitrate >= 192 ? "higher" : "standard";
}

export function cloudQuality(file: NeteaseTrackDTO["cloudFile"]): AudioQuality | undefined {
  if (!file || (!file.format && !file.bitrateKbps)) return;
  const { badge, tier } = ONLINE_QUALITY_META[file.level];
  return {
    badge: file.bitrateKbps ? badge : (file.format ?? badge),
    tier,
    format: file.format ?? "AUDIO",
    bitrateKbps: file.bitrateKbps,
    fileSize: file.size,
    lossless: file.level === "lossless",
  };
}

export function toNeteaseTrack(dto: NeteaseTrackDTO): Track {
  return {
    id: `netease:${dto.id}`,
    source: "netease",
    sourceId: dto.id,
    ...(dto.cloudFile ? { audioQuality: cloudQuality(dto.cloudFile) } : {}),
    title: dto.title,
    artists: dto.artists,
    album: dto.album,
    coverUrl: dto.coverUrl,
    durationSec: dto.durationSec,
    liked: false,
    addedAt: Date.now(),
  };
}

export function resolvePlayableTrack(
  dto: NeteaseTrackDTO,
  matchedLocal: Map<string, Track>,
  preferLocal: boolean,
): { track: Track; isLocalMatch: boolean } {
  const local = matchedLocal.get(dto.id);
  if (preferLocal && local) {
    return { track: local, isLocalMatch: true };
  }
  return { track: toNeteaseTrack(dto), isLocalMatch: false };
}

export function buildOnlineAudioQuality(meta: NeteaseTrackUrlResult): AudioQuality | undefined {
  if (!meta.url) return undefined;
  const format = meta.format?.toUpperCase() || "AUDIO";
  const level = resolveOnlineAudioLevel(meta);
  if (!level) return undefined;
  const { tier, badge } = ONLINE_QUALITY_META[level];
  const lossless = format === "FLAC" || level === "lossless" || level === "hires";
  return {
    tier,
    badge,
    format,
    lossless,
    bitrateKbps: meta.bitrateKbps,
    fileSize: meta.size,
  };
}
