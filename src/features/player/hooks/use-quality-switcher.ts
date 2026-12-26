import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useMemo } from "react";
import { findLocalVariantsForTrack } from "@/features/local-music/utils/track-variants";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import { qualityOptionsFor } from "@/features/netease/queries/netease-queries";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { useAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";
import { type AudioQualityTier, getEaseifyDb, type Track } from "@/lib/db/db";
import type { NeteaseAudioLevel } from "@/lib/netease";

export interface OnlineQualityOption {
  level: NeteaseAudioLevel;
  label: string;
  badge: string;
  tier: AudioQualityTier;
  playable: boolean;
}

const ONLINE_QUALITY_META: Record<
  NeteaseAudioLevel,
  Omit<OnlineQualityOption, "level" | "playable">
> = {
  hires: { label: "Hi-Res", badge: "Hi-Res", tier: "hi-res" },
  lossless: { label: "无损", badge: "SQ", tier: "lossless" },
  exhigh: { label: "极高", badge: "HQ", tier: "hq" },
  standard: { label: "标准", badge: "STD", tier: "standard" },
};

export const DEFAULT_ONLINE_QUALITY_CHOICES: ReadonlyArray<OnlineQualityOption> = (
  ["hires", "lossless", "exhigh", "standard"] as const
).map((level) => ({
  level,
  ...ONLINE_QUALITY_META[level],
  playable: true,
}));

function fallbackOnlineBadge(level: NeteaseAudioLevel): { label: string; tier: AudioQualityTier } {
  const meta = ONLINE_QUALITY_META[level];
  return meta ? { label: meta.badge, tier: meta.tier } : { label: "HQ", tier: "hq" };
}

export function useQualitySwitcher(open = false) {
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const activeQuality = usePlayerStore((s) => s.activeQuality);
  const activeOnlineLevel = usePlayerStore((s) => s.activeOnlineLevel);
  const replaceCurrentTrack = usePlayerStore((s) => s.replaceCurrentTrack);
  const { settings: audioSource, setQuality } = useAudioSourceSettings();
  const session = useNeteaseSession();

  const allLocalTracks = useLiveQuery(async () => {
    if (!currentTrack) return [];
    const db = getEaseifyDb();
    if (!db) return [];
    return db.tracks.where("source").equals("local").toArray();
  }, [currentTrack?.id]);

  const localVariants = useMemo(() => {
    if (!currentTrack) return [];
    return findLocalVariantsForTrack(currentTrack, allLocalTracks ?? []);
  }, [currentTrack, allLocalTracks]);

  const isLocalTrack = currentTrack?.source === "local";
  const onlineMatchId = useMemo(() => {
    if (!currentTrack || currentTrack.source !== "netease") return null;
    return currentTrack.sourceId;
  }, [currentTrack]);

  const shouldProbeQualities = Boolean(open || isPlaying);
  const baseQualityOptions = qualityOptionsFor(onlineMatchId ?? "", session);
  const qualitiesQuery = useQuery({
    ...baseQualityOptions,
    enabled: Boolean(shouldProbeQualities && baseQualityOptions.enabled),
  });

  const onlineOptions = useMemo<OnlineQualityOption[]>(() => {
    if (!onlineMatchId) return [];
    const available = qualitiesQuery.data;
    if (available && available.length > 0) {
      return available.map((item) => ({
        level: item.level,
        ...ONLINE_QUALITY_META[item.level],
        playable: item.playable,
      }));
    }
    if (qualitiesQuery.isPending || qualitiesQuery.isFetching) return [];
    return DEFAULT_ONLINE_QUALITY_CHOICES.map((item) => ({
      ...item,
      playable: currentTrack?.source === "netease" && activeOnlineLevel === item.level,
    }));
  }, [
    onlineMatchId,
    qualitiesQuery.data,
    qualitiesQuery.isPending,
    qualitiesQuery.isFetching,
    currentTrack?.source,
    activeOnlineLevel,
  ]);

  const effectiveOnlineLevel = useMemo<NeteaseAudioLevel | null>(() => {
    if (currentTrack?.source !== "netease") return null;
    if (activeOnlineLevel && onlineOptions.some((item) => item.level === activeOnlineLevel)) {
      return activeOnlineLevel;
    }
    const matchingSelected = onlineOptions.find(
      (item) => item.level === audioSource.quality && item.playable,
    );
    if (matchingSelected) return matchingSelected.level;
    return onlineOptions.find((item) => item.playable)?.level ?? audioSource.quality;
  }, [currentTrack?.source, activeOnlineLevel, onlineOptions, audioSource.quality]);

  const resolvedQuality =
    activeQuality ??
    (currentTrack?.source === "local" ? (currentTrack.audioQuality ?? null) : null);

  const badge = useMemo<{ label: string; tier: AudioQualityTier } | null>(() => {
    if (!currentTrack) return null;
    if (resolvedQuality) {
      return { label: resolvedQuality.badge, tier: resolvedQuality.tier };
    }
    if (currentTrack.source === "netease") {
      return fallbackOnlineBadge(audioSource.quality);
    }
    return { label: "本地", tier: "standard" };
  }, [currentTrack, resolvedQuality, audioSource.quality]);

  const selectLocalVariant = useCallback(
    (variant: Track) => {
      if (!currentTrack || variant.id === currentTrack.id) return;
      replaceCurrentTrack(variant, { preserveTime: true });
    },
    [currentTrack, replaceCurrentTrack],
  );

  const selectOnlineLevel = useCallback(
    (level: NeteaseAudioLevel) => {
      if (!currentTrack || !onlineMatchId) return;
      setQuality(level);

      if (currentTrack.source === "netease") {
        if (effectiveOnlineLevel === level && audioSource.quality === level) return;
        replaceCurrentTrack(currentTrack, { preserveTime: true, forceReload: true });
        return;
      }

      const onlineTrack: Track = {
        id: `netease:${onlineMatchId}`,
        source: "netease",
        sourceId: onlineMatchId,
        title: currentTrack.title,
        artists: currentTrack.artists,
        album: currentTrack.album,
        coverUrl: currentTrack.onlineMatch?.coverUrl ?? currentTrack.coverUrl,
        durationSec: currentTrack.durationSec,
        liked: currentTrack.liked,
        addedAt: currentTrack.addedAt,
      };
      replaceCurrentTrack(onlineTrack, { preserveTime: true, forceReload: true });
    },
    [
      currentTrack,
      onlineMatchId,
      effectiveOnlineLevel,
      audioSource.quality,
      setQuality,
      replaceCurrentTrack,
    ],
  );

  const canSwitch = isLocalTrack ? localVariants.length > 1 : Boolean(onlineMatchId);

  return {
    currentTrack,
    badge,
    resolvedQuality,
    localVariants,
    onlineMatchId,
    onlineOptions,
    onlineQualitiesLoading: Boolean(
      onlineMatchId &&
      shouldProbeQualities &&
      (qualitiesQuery.isPending || qualitiesQuery.isFetching),
    ),
    effectiveOnlineLevel,
    canSwitch,
    selectLocalVariant,
    selectOnlineLevel,
  };
}
