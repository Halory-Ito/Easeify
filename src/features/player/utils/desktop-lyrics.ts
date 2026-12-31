import { findActiveLyricIndex, type ParsedLyrics } from "@/features/local-music/utils/lrc-parser";
import type { Layer } from "@/features/player/utils/lyric-layers";
import {
  findActiveYrcIndex,
  type ParsedYrcLyrics,
  type YrcLine,
} from "@/features/player/utils/yrc-parser";

export const DESKTOP_LYRICS_WINDOW_LABEL = "desktop-lyrics";
export const DESKTOP_LYRICS_SETTINGS_KEY = "easeify:desktop-lyrics-settings";
export const DESKTOP_LYRICS_STATE_EVENT = "desktop-lyrics:state";
export const DESKTOP_LYRICS_COMMAND_EVENT = "desktop-lyrics:command";
export const DESKTOP_LYRICS_LOCK_EVENT = "desktop-lyrics:lock-changed";
export const DESKTOP_LYRICS_LOCKED_HOVER_EVENT = "desktop-lyrics:locked-hover";
export const DESKTOP_LYRICS_CLOSED_EVENT = "desktop-lyrics:closed";

export const DESKTOP_LYRICS_MIN_FONT_SIZE = 18;
export const DESKTOP_LYRICS_MAX_FONT_SIZE = 40;
export const DESKTOP_LYRICS_DEFAULT_FONT_SIZE = 26;

export const DESKTOP_LYRICS_LAYOUTS = ["trans", "roma", "dual", "single"] as const;
export type DesktopLyricsLayout = (typeof DESKTOP_LYRICS_LAYOUTS)[number];

export const DESKTOP_LYRICS_ALIGNS = ["left", "center", "right"] as const;
export type DesktopLyricsAlign = (typeof DESKTOP_LYRICS_ALIGNS)[number];

export interface DesktopLyricsBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopLyricsSettings {
  layout: DesktopLyricsLayout;
  align: DesktopLyricsAlign;
  fontSize: number;
  karaoke: boolean;
  locked: boolean;
  bounds: DesktopLyricsBounds | null;
}

export const DEFAULT_DESKTOP_LYRICS_SETTINGS: DesktopLyricsSettings = {
  layout: "trans",
  align: "center",
  fontSize: DESKTOP_LYRICS_DEFAULT_FONT_SIZE,
  karaoke: true,
  locked: false,
  bounds: null,
};

export interface DesktopLyricsSnapshot {
  trackId: string | null;
  title: string;
  artist: string;
  isPlaying: boolean;
  synced: boolean;
  hasTranslation: boolean;
  hasRomanization: boolean;
  mainText: string;
  subText: string;
  subMuted: boolean;
  dualAlternate: boolean;
  lineKey: string;
  yrcLine: YrcLine | null;
  currentTimeSec: number;
  sentAtMs: number;
}

export type DesktopLyricsCommand =
  | { type: "toggle-play" }
  | { type: "prev" }
  | { type: "next" }
  | { type: "request-sync" }
  | { type: "close" }
  | { type: "toggle-lock" }
  | { type: "set-locked"; locked: boolean }
  | { type: "set-layout"; layout: DesktopLyricsLayout }
  | { type: "adjust-font-size"; delta: number };

export function clampDesktopLyricsFontSize(value: number): number {
  if (!Number.isFinite(value)) return DESKTOP_LYRICS_DEFAULT_FONT_SIZE;
  return Math.min(
    DESKTOP_LYRICS_MAX_FONT_SIZE,
    Math.max(DESKTOP_LYRICS_MIN_FONT_SIZE, Math.round(value)),
  );
}

function parseBounds(raw: unknown): DesktopLyricsBounds | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  const x = candidate.x;
  const y = candidate.y;
  const width = candidate.width;
  const height = candidate.height;
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    typeof y !== "number" ||
    !Number.isFinite(y) ||
    typeof width !== "number" ||
    !Number.isFinite(width) ||
    width < 280 ||
    typeof height !== "number" ||
    !Number.isFinite(height) ||
    height < 72
  ) {
    return null;
  }
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

export function parseDesktopLyricsSettings(raw: string | null): DesktopLyricsSettings {
  if (!raw) return DEFAULT_DESKTOP_LYRICS_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<DesktopLyricsSettings>;
    const layout = DESKTOP_LYRICS_LAYOUTS.includes(parsed.layout as DesktopLyricsLayout)
      ? (parsed.layout as DesktopLyricsLayout)
      : DEFAULT_DESKTOP_LYRICS_SETTINGS.layout;
    const align = DESKTOP_LYRICS_ALIGNS.includes(parsed.align as DesktopLyricsAlign)
      ? (parsed.align as DesktopLyricsAlign)
      : DEFAULT_DESKTOP_LYRICS_SETTINGS.align;
    const fontSize =
      typeof parsed.fontSize === "number"
        ? clampDesktopLyricsFontSize(parsed.fontSize)
        : DEFAULT_DESKTOP_LYRICS_SETTINGS.fontSize;
    const karaoke =
      typeof parsed.karaoke === "boolean"
        ? parsed.karaoke
        : DEFAULT_DESKTOP_LYRICS_SETTINGS.karaoke;
    const locked =
      typeof parsed.locked === "boolean" ? parsed.locked : DEFAULT_DESKTOP_LYRICS_SETTINGS.locked;
    const bounds = parseBounds(parsed.bounds);
    return { layout, align, fontSize, karaoke, locked, bounds };
  } catch {
    return DEFAULT_DESKTOP_LYRICS_SETTINGS;
  }
}

export function readDesktopLyricsSettings(): DesktopLyricsSettings {
  if (typeof window === "undefined") return DEFAULT_DESKTOP_LYRICS_SETTINGS;
  try {
    return parseDesktopLyricsSettings(window.localStorage.getItem(DESKTOP_LYRICS_SETTINGS_KEY));
  } catch {
    return DEFAULT_DESKTOP_LYRICS_SETTINGS;
  }
}

export function saveDesktopLyricsSettings(settings: DesktopLyricsSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DESKTOP_LYRICS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

function findMatchingSecondaryText(
  secondary: ParsedLyrics,
  targetTimeSec: number | null,
  fallbackIndex: number,
): string {
  if (secondary.lines.length === 0) return "";
  if (targetTimeSec === null || !secondary.synced) {
    return secondary.lines[fallbackIndex]?.text ?? "";
  }

  let bestText = "";
  let bestDiff = Infinity;
  for (const line of secondary.lines) {
    if (line.timeSec === null) continue;
    const diff = Math.abs(line.timeSec - targetTimeSec);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestText = line.text;
    }
    if (line.timeSec > targetTimeSec + 0.45) break;
  }
  return bestDiff <= 0.45 ? bestText : "";
}

export function buildDesktopLyricsSnapshot(input: {
  track: { id: string; title: string; artists: string[] } | null;
  isPlaying: boolean;
  currentTimeSec: number;
  layersData: Record<Layer, ParsedLyrics>;
  yrcLyrics: ParsedYrcLyrics;
  layout: DesktopLyricsLayout;
  sentAtMs?: number;
}): DesktopLyricsSnapshot {
  const { track, isPlaying, currentTimeSec, layersData, yrcLyrics, layout } = input;
  const sentAtMs = input.sentAtMs ?? Date.now();
  const hasTranslation = layersData.译.lines.length > 0;
  const hasRomanization = layersData.音.lines.length > 0;

  if (!track) {
    return {
      trackId: null,
      title: "Easeify",
      artist: "",
      isPlaying: false,
      synced: false,
      hasTranslation: false,
      hasRomanization: false,
      mainText: "Easeify 桌面歌词",
      subText: "播放任意歌曲即可同步显示歌词",
      subMuted: true,
      dualAlternate: false,
      lineKey: "idle",
      yrcLine: null,
      currentTimeSec: 0,
      sentAtMs,
    };
  }

  const artist = track.artists.join(" / ");
  const hasYrc = yrcLyrics.lines.length > 0;
  const original = layersData.原;

  if (hasYrc) {
    const activeYrcIdx = findActiveYrcIndex(yrcLyrics.lines, currentTimeSec);
    const activeLine = activeYrcIdx >= 0 ? yrcLyrics.lines[activeYrcIdx] : null;
    const nextLine =
      activeYrcIdx >= 0
        ? (yrcLyrics.lines[activeYrcIdx + 1] ?? null)
        : (yrcLyrics.lines[0] ?? null);

    if (!activeLine) {
      return {
        trackId: track.id,
        title: track.title,
        artist,
        isPlaying,
        synced: true,
        hasTranslation,
        hasRomanization,
        mainText: track.title,
        subText: artist || nextLine?.text || "",
        subMuted: true,
        dualAlternate: false,
        lineKey: `${track.id}:intro`,
        yrcLine: null,
        currentTimeSec,
        sentAtMs,
      };
    }

    let subText = "";
    let subMuted = false;
    let dualAlternate = false;

    if (layout === "trans") {
      subText = findMatchingSecondaryText(layersData.译, activeLine.startSec, activeYrcIdx);
    } else if (layout === "roma") {
      subText = findMatchingSecondaryText(layersData.音, activeLine.startSec, activeYrcIdx);
    } else if (layout === "dual") {
      subText = nextLine?.text ?? "";
      subMuted = true;
      dualAlternate = Boolean(subText);
    }

    return {
      trackId: track.id,
      title: track.title,
      artist,
      isPlaying,
      synced: true,
      hasTranslation,
      hasRomanization,
      mainText: activeLine.text,
      subText,
      subMuted,
      dualAlternate,
      lineKey: `${track.id}:yrc:${activeYrcIdx}`,
      yrcLine: activeLine,
      currentTimeSec,
      sentAtMs,
    };
  }

  if (original.lines.length === 0) {
    return {
      trackId: track.id,
      title: track.title,
      artist,
      isPlaying,
      synced: false,
      hasTranslation,
      hasRomanization,
      mainText: track.title,
      subText: artist || "暂无歌词",
      subMuted: true,
      dualAlternate: false,
      lineKey: `${track.id}:empty`,
      yrcLine: null,
      currentTimeSec,
      sentAtMs,
    };
  }

  if (!original.synced) {
    return {
      trackId: track.id,
      title: track.title,
      artist,
      isPlaying,
      synced: false,
      hasTranslation,
      hasRomanization,
      mainText: original.lines[0]?.text ?? track.title,
      subText: layout === "single" ? "" : (original.lines[1]?.text ?? artist),
      subMuted: true,
      dualAlternate: false,
      lineKey: `${track.id}:plain`,
      yrcLine: null,
      currentTimeSec,
      sentAtMs,
    };
  }

  const activeIdx = findActiveLyricIndex(original.lines, currentTimeSec);
  const activeLine = activeIdx >= 0 ? original.lines[activeIdx] : null;
  const nextLine =
    activeIdx >= 0 ? (original.lines[activeIdx + 1] ?? null) : (original.lines[0] ?? null);

  if (!activeLine) {
    return {
      trackId: track.id,
      title: track.title,
      artist,
      isPlaying,
      synced: true,
      hasTranslation,
      hasRomanization,
      mainText: track.title,
      subText: artist || nextLine?.text || "",
      subMuted: true,
      dualAlternate: false,
      lineKey: `${track.id}:intro`,
      yrcLine: null,
      currentTimeSec,
      sentAtMs,
    };
  }

  let subText = "";
  let subMuted = false;
  let dualAlternate = false;

  if (layout === "trans") {
    subText = findMatchingSecondaryText(layersData.译, activeLine.timeSec, activeIdx);
  } else if (layout === "roma") {
    subText = findMatchingSecondaryText(layersData.音, activeLine.timeSec, activeIdx);
  } else if (layout === "dual") {
    subText = nextLine?.text ?? "";
    subMuted = true;
    dualAlternate = Boolean(subText);
  }

  return {
    trackId: track.id,
    title: track.title,
    artist,
    isPlaying,
    synced: true,
    hasTranslation,
    hasRomanization,
    mainText: activeLine.text,
    subText,
    subMuted,
    dualAlternate,
    lineKey: `${track.id}:lrc:${activeIdx}`,
    yrcLine: null,
    currentTimeSec,
    sentAtMs,
  };
}
