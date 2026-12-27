import type { AudioQualityTier } from "@/lib/db/db";
import { NETEASE_AUDIO_LEVELS, type NeteaseAudioLevel } from "@/lib/netease-core/types";
export interface OnlineQualityOption {
  level: NeteaseAudioLevel;
  label: string;
  badge: string;
  tier: AudioQualityTier;
  playable: boolean;
}

export const ONLINE_QUALITY_META: Record<
  NeteaseAudioLevel,
  Omit<OnlineQualityOption, "level" | "playable">
> = {
  higher: { label: "较高", badge: "HD", tier: "hq" },
  jyeffect: { label: "高清臻音", badge: "臻音", tier: "hi-res" },
  sky: { label: "沉浸环绕声", badge: "环绕", tier: "hi-res" },
  dolby: { label: "杜比全景声", badge: "Dolby", tier: "hi-res" },
  vivid: { label: "臻音全景声", badge: "Vivid", tier: "hi-res" },
  jymaster: { label: "超清母带", badge: "母带", tier: "hi-res" },
  hires: { label: "Hi-Res", badge: "Hi-Res", tier: "hi-res" },
  lossless: { label: "无损", badge: "SQ", tier: "lossless" },
  exhigh: { label: "极高", badge: "HQ", tier: "hq" },
  standard: { label: "标准", badge: "STD", tier: "standard" },
};

export const DEFAULT_ONLINE_QUALITY_CHOICES: ReadonlyArray<OnlineQualityOption> =
  NETEASE_AUDIO_LEVELS.map((level) => ({
    level,
    ...ONLINE_QUALITY_META[level],
    playable: false,
  }));

export function playbackQualityChoices(
  available: ReadonlyArray<{ level: NeteaseAudioLevel; playable: boolean }> | undefined,
  activeLevel: NeteaseAudioLevel | null,
): OnlineQualityOption[] {
  const playable = new Set(available?.filter((item) => item.playable).map((item) => item.level));
  // A loaded stream is direct evidence even when a separate probe fails.
  if (activeLevel) playable.add(activeLevel);
  return DEFAULT_ONLINE_QUALITY_CHOICES.map((item) => ({
    ...item,
    playable: playable.has(item.level),
  }));
}

export function preferredQuality(
  options: readonly OnlineQualityOption[],
  active: NeteaseAudioLevel | null,
  preferred: NeteaseAudioLevel,
) {
  return (
    active ??
    options.find((item) => item.level === preferred && item.playable)?.level ??
    options.findLast((item) => item.playable)?.level ??
    null
  );
}
