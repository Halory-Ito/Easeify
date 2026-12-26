import {
  DAILY_RECOMMEND_SOURCE,
  PRIVATE_RADAR_PLAYLIST_ID,
} from "@/features/library/utils/playlist-id";

export type DynamicPlaylistKind = "daily" | "radar";

/**
 * NetEase daily recommendations reset at 06:00 Beijing Time (UTC+8).
 * Adding +2 hours to UTC aligns 06:00 UTC+8 cleanly with UTC midnight (00:00 UTC).
 */
const CYCLE_SHIFT_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Wait 1 minute past 06:00 UTC+8 before firing scheduled refresh so upstream rollover completes. */
const REFRESH_BUFFER_MS = 60 * 1000;

export function getDynamicPlaylistKind(sourceId?: string): DynamicPlaylistKind | null {
  if (sourceId === DAILY_RECOMMEND_SOURCE) return "daily";
  if (sourceId === PRIVATE_RADAR_PLAYLIST_ID) return "radar";
  return null;
}

export function getNeteaseRefreshCycleKey(timestamp = Date.now()): string {
  const shifted = new Date(timestamp + CYCLE_SHIFT_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function msUntilNextNeteaseRefresh(timestamp = Date.now()): number {
  const shiftedMs = timestamp + CYCLE_SHIFT_MS;
  const nextBoundaryShifted = (Math.floor(shiftedMs / DAY_MS) + 1) * DAY_MS;
  return nextBoundaryShifted - shiftedMs + REFRESH_BUFFER_MS;
}

export function needsDynamicPlaylistSync(
  playlist: { sourceId?: string; lastSyncedCycle?: string },
  cycleKey: string,
): boolean {
  return (
    getDynamicPlaylistKind(playlist.sourceId) !== null && playlist.lastSyncedCycle !== cycleKey
  );
}

export const PRIVATE_RADAR_DEFAULT_NAME = "私人雷达";

export function shouldNormalizeRadarTitle(currentName: string): boolean {
  const trimmed = currentName.trim();
  if (!trimmed || trimmed === PRIVATE_RADAR_DEFAULT_NAME) return false;
  return trimmed.includes("私人雷达") || trimmed.startsWith("今天");
}
