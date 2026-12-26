import type { AudioQuality, AudioQualityTier, Track } from "@/lib/db/db";
import type { NeteaseAudioLevel, NeteaseTrackDTO, NeteaseTrackUrlResult } from "@/lib/netease";

export function resolveOnlineAudioLevel(meta: NeteaseTrackUrlResult): NeteaseAudioLevel | null {
  if (!meta.url) return null;
  const level = meta.level?.toLowerCase();
  if (
    level === "hires" ||
    level === "jymaster" ||
    level === "jyeffect" ||
    level === "sky" ||
    level === "vivid"
  ) {
    return "hires";
  }
  if (level === "lossless" || meta.format?.toUpperCase() === "FLAC") {
    return "lossless";
  }
  if (level === "exhigh" || (meta.bitrateKbps ?? 0) >= 256) {
    return "exhigh";
  }
  return "standard";
}

export function toNeteaseTrack(dto: NeteaseTrackDTO): Track {
  return {
    id: `netease:${dto.id}`,
    source: "netease",
    sourceId: dto.id,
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
  const level = meta.level?.toLowerCase();

  let tier: AudioQualityTier = "standard";
  let badge = "STD";
  let lossless = false;

  if (level === "hires" || level === "jymaster") {
    tier = "hi-res";
    badge = "Hi-Res";
    lossless = true;
  } else if (level === "lossless" || format === "FLAC") {
    tier = "lossless";
    badge = "SQ";
    lossless = true;
  } else if (level === "exhigh" || (meta.bitrateKbps ?? 0) >= 256) {
    tier = "hq";
    badge = "HQ";
  }

  return {
    tier,
    badge,
    format,
    lossless,
    bitrateKbps: meta.bitrateKbps,
    fileSize: meta.size,
  };
}
