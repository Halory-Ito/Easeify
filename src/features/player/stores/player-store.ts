import { create } from "zustand";
import type { Layer } from "../utils/lyric-layers";
import type { AudioQuality, Track } from "@/lib/db/db";
import type { NeteaseAudioLevel } from "@/lib/netease";

export type RepeatMode = "off" | "all" | "one";
export const controlsModes = ["always", "hidden", "auto"] as const;
type ControlsMode = (typeof controlsModes)[number];
export const nextControlsMode = { always: "hidden", hidden: "auto", auto: "always" } as const;

interface PlayerState {
  playlistId?: string;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  controlsMode: ControlsMode;
  cycleControlsMode: () => void;
  panel: "lyrics" | "queue" | null;
  lyricLayers: Layer[];
  toggleQueue: () => void;
  playbackError: string | null;
  activeQuality: AudioQuality | null;
  activeOnlineLevel: NeteaseAudioLevel | null;
  streamRevision: number;

  setQueue: (tracks: Track[], startIndex?: number, playlistId?: string) => void;
  playTrack: (track: Track) => void;
  replaceCurrentTrack: (
    track: Track,
    options?: { preserveTime?: boolean; forceReload?: boolean },
  ) => void;
  setActiveQuality: (quality: AudioQuality | null, onlineLevel?: NeteaseAudioLevel | null) => void;
  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  toggleLyrics: () => void;
  setShowLyrics: (open: boolean) => void;
  setPlaybackError: (message: string | null) => void;
}

const REPEAT_CYCLE: RepeatMode[] = ["off", "all", "one"];

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  currentIndex: -1,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeatMode: "off",
  controlsMode: "auto",
  cycleControlsMode: () => set((state) => ({ controlsMode: nextControlsMode[state.controlsMode] })),
  panel: null,
  lyricLayers: ["原"],
  playbackError: null,
  activeQuality: null,
  activeOnlineLevel: null,
  streamRevision: 0,

  setQueue: (tracks, startIndex = 0, playlistId) => {
    const safeIndex = tracks.length > 0 ? Math.max(0, Math.min(startIndex, tracks.length - 1)) : -1;
    const nextTrack = safeIndex >= 0 ? tracks[safeIndex] : undefined;
    set({
      playlistId,
      queue: tracks,
      currentIndex: safeIndex,
      currentTime: 0,
      duration: nextTrack?.durationSec ?? 0,
      isPlaying: tracks.length > 0,
      playbackError: null,
      activeQuality: nextTrack?.source === "local" ? (nextTrack.audioQuality ?? null) : null,
      activeOnlineLevel: null,
    });
  },

  playTrack: (track) =>
    set({
      queue: [track],
      playlistId: undefined,
      currentIndex: 0,
      currentTime: 0,
      duration: track.durationSec,
      isPlaying: true,
      playbackError: null,
      activeQuality: track.source === "local" ? (track.audioQuality ?? null) : null,
      activeOnlineLevel: null,
    }),

  replaceCurrentTrack: (track, options) => {
    const { queue, currentIndex, currentTime, duration, streamRevision } = get();
    if (currentIndex < 0 || currentIndex >= queue.length) return;
    const nextQueue = [...queue];
    nextQueue[currentIndex] = track;
    set({
      queue: nextQueue,
      currentTime: options?.preserveTime ? currentTime : 0,
      duration: track.durationSec > 0 ? track.durationSec : duration,
      isPlaying: true,
      playbackError: null,
      activeQuality: track.source === "local" ? (track.audioQuality ?? null) : null,
      activeOnlineLevel: null,
      streamRevision: options?.forceReload ? streamRevision + 1 : streamRevision,
    });
  },

  setActiveQuality: (activeQuality, activeOnlineLevel = null) =>
    set({ activeQuality, activeOnlineLevel }),

  setPlaying: (isPlaying) => set({ isPlaying }),

  togglePlay: () => {
    const { queue, currentIndex, isPlaying } = get();
    if (queue.length === 0 || currentIndex < 0) return;
    set({ isPlaying: !isPlaying });
  },

  nextTrack: () => {
    const { queue, currentIndex, repeatMode, shuffle } = get();
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      let nextIdx = currentIndex;
      while (nextIdx === currentIndex) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      const nextTrack = queue[nextIdx];
      set({
        currentIndex: nextIdx,
        currentTime: 0,
        isPlaying: true,
        activeQuality: nextTrack?.source === "local" ? (nextTrack.audioQuality ?? null) : null,
        activeOnlineLevel: null,
      });
      return;
    }
    const nextIdx = currentIndex + 1;
    if (nextIdx < queue.length) {
      const nextTrack = queue[nextIdx];
      set({
        currentIndex: nextIdx,
        currentTime: 0,
        isPlaying: true,
        activeQuality: nextTrack?.source === "local" ? (nextTrack.audioQuality ?? null) : null,
        activeOnlineLevel: null,
      });
    } else if (repeatMode === "all") {
      const firstTrack = queue[0];
      set({
        currentIndex: 0,
        currentTime: 0,
        isPlaying: true,
        activeQuality: firstTrack?.source === "local" ? (firstTrack.audioQuality ?? null) : null,
        activeOnlineLevel: null,
      });
    } else {
      set({ isPlaying: false });
    }
  },

  prevTrack: () => {
    const { queue, currentIndex, currentTime } = get();
    if (queue.length === 0) return;
    if (currentTime > 3) {
      set({ currentTime: 0 });
      return;
    }
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    const prevTrack = queue[prevIdx];
    set({
      currentIndex: prevIdx,
      currentTime: 0,
      isPlaying: true,
      activeQuality: prevTrack?.source === "local" ? (prevTrack.audioQuality ?? null) : null,
      activeOnlineLevel: null,
    });
  },

  setCurrentTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)), muted: volume <= 0 }),
  toggleMute: () => set((state) => ({ muted: !state.muted })),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  cycleRepeatMode: () =>
    set((state) => {
      const idx = REPEAT_CYCLE.indexOf(state.repeatMode);
      return { repeatMode: REPEAT_CYCLE[(idx + 1) % REPEAT_CYCLE.length] };
    }),
  toggleQueue: () => set((state) => ({ panel: state.panel === "queue" ? null : "queue" })),
  toggleLyrics: () => set((state) => ({ panel: state.panel === "lyrics" ? null : "lyrics" })),
  setShowLyrics: (open) => set({ panel: open ? "lyrics" : null }),
  setPlaybackError: (playbackError) => set({ playbackError }),
}));

export function selectCurrentTrack(state: PlayerState): Track | null {
  if (state.currentIndex < 0 || state.currentIndex >= state.queue.length) {
    return null;
  }
  return state.queue[state.currentIndex] ?? null;
}
