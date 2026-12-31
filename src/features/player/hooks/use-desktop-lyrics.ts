import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { useTrackLyrics } from "@/features/local-music/hooks/use-local-music";
import { useOnlineLyricsSync } from "@/features/netease/hooks/use-online-lyrics";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import {
  buildDesktopLyricsSnapshot,
  clampDesktopLyricsFontSize,
  DEFAULT_DESKTOP_LYRICS_SETTINGS,
  DESKTOP_LYRICS_CLOSED_EVENT,
  DESKTOP_LYRICS_COMMAND_EVENT,
  DESKTOP_LYRICS_LOCK_EVENT,
  DESKTOP_LYRICS_LOCKED_HOVER_EVENT,
  DESKTOP_LYRICS_SETTINGS_KEY,
  DESKTOP_LYRICS_STATE_EVENT,
  DESKTOP_LYRICS_WINDOW_LABEL,
  type DesktopLyricsCommand,
  type DesktopLyricsSettings,
  type DesktopLyricsSnapshot,
  parseDesktopLyricsSettings,
  readDesktopLyricsSettings,
  saveDesktopLyricsSettings,
} from "@/features/player/utils/desktop-lyrics";
import { parseYrc } from "@/features/player/utils/yrc-parser";
import {
  closeDesktopLyricsWindow,
  emitToTauriWindow,
  isDesktopLyricsWindowOpen,
  isTauriRuntime,
  listenTauriEvent,
  openDesktopLyricsWindow,
  setDesktopLyricsLocked,
  subscribeNativeWindowBounds,
} from "@/lib/tauri";

interface DesktopLyricsStore {
  open: boolean;
  settings: DesktopLyricsSettings;
  hydrate: () => void;
  setOpenState: (open: boolean) => void;
  updateSettings: (patch: Partial<DesktopLyricsSettings>) => void;
  openWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  toggleOpen: () => Promise<void>;
  setLocked: (locked: boolean) => Promise<void>;
  toggleLocked: () => Promise<void>;
  resetBounds: () => Promise<void>;
}

export const useDesktopLyricsStore = create<DesktopLyricsStore>((set, get) => ({
  open: false,
  settings: DEFAULT_DESKTOP_LYRICS_SETTINGS,

  hydrate() {
    set({ settings: readDesktopLyricsSettings() });
  },

  setOpenState(open) {
    set({ open });
  },

  updateSettings(patch) {
    const prev = get().settings;
    const next: DesktopLyricsSettings = {
      ...prev,
      ...patch,
      fontSize:
        patch.fontSize !== undefined ? clampDesktopLyricsFontSize(patch.fontSize) : prev.fontSize,
    };
    saveDesktopLyricsSettings(next);
    set({ settings: next });
  },

  async openWindow() {
    if (!isTauriRuntime()) return;
    const { settings } = get();
    await openDesktopLyricsWindow({
      x: settings.bounds?.x,
      y: settings.bounds?.y,
      width: settings.bounds?.width,
      height: settings.bounds?.height,
      locked: settings.locked,
    });
    set({ open: true });
  },

  async closeWindow() {
    if (!isTauriRuntime()) {
      set({ open: false });
      return;
    }
    await closeDesktopLyricsWindow();
    set({ open: false });
  },

  async toggleOpen() {
    if (get().open) {
      await get().closeWindow();
    } else {
      await get().openWindow();
    }
  },

  async setLocked(locked) {
    get().updateSettings({ locked });
    if (isTauriRuntime()) {
      await setDesktopLyricsLocked(locked);
    }
  },

  async toggleLocked() {
    await get().setLocked(!get().settings.locked);
  },

  async resetBounds() {
    get().updateSettings({ bounds: null });
    if (get().open && isTauriRuntime()) {
      await closeDesktopLyricsWindow();
      await openDesktopLyricsWindow({ locked: get().settings.locked });
    }
  },
}));

/**
 * Mounted once in the main window. Synchronizes active track & lyric lines to the
 * floating desktop lyrics window only while that window is open.
 */
export function useDesktopLyricsHostSync(): void {
  const open = useDesktopLyricsStore((state) => state.open);
  const layout = useDesktopLyricsStore((state) => state.settings.layout);
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const currentTime = usePlayerStore((state) => state.currentTime);

  const activeTrack = open ? currentTrack : null;
  const { layersData, yrc } = useTrackLyrics(activeTrack?.id);
  useOnlineLyricsSync(activeTrack, open);

  const yrcLyrics = useMemo(() => parseYrc(yrc), [yrc]);

  const snapshot = useMemo(
    () =>
      buildDesktopLyricsSnapshot({
        track: activeTrack,
        isPlaying,
        currentTimeSec: currentTime,
        layersData,
        yrcLyrics,
        layout,
      }),
    [activeTrack, isPlaying, currentTime, layersData, yrcLyrics, layout],
  );

  const snapshotRef = useRef<DesktopLyricsSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  const lastEmittedRef = useRef<{
    signature: string;
    timeSec: number;
    sentAtMs: number;
    isPlaying: boolean;
  } | null>(null);

  const emitSnapshot = useCallback((force = false) => {
    if (!isTauriRuntime() || !useDesktopLyricsStore.getState().open) return;
    const current = snapshotRef.current;
    const signature = [
      current.trackId ?? "",
      current.isPlaying ? "1" : "0",
      current.lineKey,
      current.mainText,
      current.subText,
      current.subMuted ? "1" : "0",
      current.dualAlternate ? "1" : "0",
      current.hasTranslation ? "1" : "0",
      current.hasRomanization ? "1" : "0",
      current.yrcLine?.startSec ?? "",
    ].join("|");

    const prev = lastEmittedRef.current;
    if (!force && prev && prev.signature === signature) {
      if (!current.isPlaying) return;
      const elapsedSec = (Date.now() - prev.sentAtMs) / 1000;
      const expectedTime = prev.timeSec + elapsedSec;
      // Only re-emit during continuous playback if the user sought or clock drifted.
      if (Math.abs(current.currentTimeSec - expectedTime) < 0.65) {
        return;
      }
    }

    const payload: DesktopLyricsSnapshot = {
      ...current,
      sentAtMs: Date.now(),
    };
    lastEmittedRef.current = {
      signature,
      timeSec: payload.currentTimeSec,
      sentAtMs: payload.sentAtMs,
      isPlaying: payload.isPlaying,
    };
    void emitToTauriWindow(DESKTOP_LYRICS_WINDOW_LABEL, DESKTOP_LYRICS_STATE_EVENT, payload);
  }, []);

  // Hydrate persisted settings and sync runtime events from Tauri.
  useEffect(() => {
    useDesktopLyricsStore.getState().hydrate();
    if (!isTauriRuntime()) return;

    let active = true;
    void isDesktopLyricsWindowOpen().then((isOpen) => {
      if (active) useDesktopLyricsStore.getState().setOpenState(isOpen);
    });

    const handleStorage = (event: StorageEvent) => {
      if (event.key === DESKTOP_LYRICS_SETTINGS_KEY || event.key === null) {
        useDesktopLyricsStore.setState({
          settings: parseDesktopLyricsSettings(event.newValue),
        });
      }
    };
    window.addEventListener("storage", handleStorage);

    const cleanups: Array<() => void> = [];
    void Promise.all([
      listenTauriEvent<void>(DESKTOP_LYRICS_CLOSED_EVENT, () => {
        lastEmittedRef.current = null;
        useDesktopLyricsStore.getState().setOpenState(false);
      }),
      listenTauriEvent<boolean>(DESKTOP_LYRICS_LOCK_EVENT, (locked) => {
        useDesktopLyricsStore.getState().updateSettings({ locked });
      }),
      listenTauriEvent<DesktopLyricsCommand>(DESKTOP_LYRICS_COMMAND_EVENT, (command) => {
        const player = usePlayerStore.getState();
        const lyricsStore = useDesktopLyricsStore.getState();

        switch (command.type) {
          case "request-sync":
            emitSnapshot(true);
            break;
          case "toggle-play": {
            const track = selectCurrentTrack(player);
            if (!track) break;
            if (player.isPlaying) audioEngine.pause();
            else audioEngine.play();
            player.togglePlay();
            break;
          }
          case "prev":
            player.prevTrack();
            break;
          case "next":
            player.nextTrack();
            break;
          case "set-layout":
            lyricsStore.updateSettings({ layout: command.layout });
            break;
          case "adjust-font-size":
            lyricsStore.updateSettings({
              fontSize: clampDesktopLyricsFontSize(lyricsStore.settings.fontSize + command.delta),
            });
            break;
          case "toggle-lock":
            void lyricsStore.toggleLocked();
            break;
          case "set-locked":
            void lyricsStore.setLocked(command.locked);
            break;
          case "close":
            void lyricsStore.closeWindow();
            break;
        }
      }),
    ]).then((fns) => {
      if (!active) {
        for (const fn of fns) fn();
      } else {
        cleanups.push(...fns);
      }
    });

    return () => {
      active = false;
      window.removeEventListener("storage", handleStorage);
      for (const fn of cleanups) fn();
    };
  }, [emitSnapshot]);

  useEffect(() => {
    if (!open) {
      lastEmittedRef.current = null;
      return;
    }
    emitSnapshot(false);
  }, [open, snapshot, emitSnapshot]);
}

const INITIAL_CHILD_SNAPSHOT: DesktopLyricsSnapshot = {
  trackId: null,
  title: "Easeify",
  artist: "",
  isPlaying: false,
  synced: false,
  hasTranslation: false,
  hasRomanization: false,
  mainText: "Easeify 桌面歌词",
  subText: "正在连接播放器...",
  subMuted: true,
  dualAlternate: false,
  lineKey: "boot",
  yrcLine: null,
  currentTimeSec: 0,
  sentAtMs: 0,
};

/**
 * Runs inside the dedicated `/desktop-lyrics` floating window.
 * Receives snapshots from the main window, runs smooth rAF karaoke interpolation
 * when `yrc` is active, and persists window position/size.
 */
export function useDesktopLyricsWindowClient() {
  const [settings, setSettings] = useState<DesktopLyricsSettings>(DEFAULT_DESKTOP_LYRICS_SETTINGS);
  const [snapshot, setSnapshot] = useState<DesktopLyricsSnapshot>(INITIAL_CHILD_SNAPSHOT);
  const [displayTimeSec, setDisplayTimeSec] = useState(0);
  const [lockedHovered, setLockedHovered] = useState(false);
  const hasSnapshotRef = useRef(false);

  const sendCommand = useCallback((command: DesktopLyricsCommand) => {
    void emitToTauriWindow("main", DESKTOP_LYRICS_COMMAND_EVENT, command);
  }, []);

  const setLocked = useCallback(async (locked: boolean) => {
    if (!locked) {
      setLockedHovered(false);
    }
    setSettings((prev) => {
      const next = { ...prev, locked };
      saveDesktopLyricsSettings(next);
      return next;
    });
    if (isTauriRuntime()) {
      await setDesktopLyricsLocked(locked);
    } else {
      void emitToTauriWindow("main", DESKTOP_LYRICS_COMMAND_EVENT, {
        type: "set-locked",
        locked,
      } satisfies DesktopLyricsCommand);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-transparent", "true");
    setSettings(readDesktopLyricsSettings());

    const handleStorage = (event: StorageEvent) => {
      if (event.key === DESKTOP_LYRICS_SETTINGS_KEY || event.key === null) {
        const parsed = parseDesktopLyricsSettings(event.newValue);
        setSettings(parsed);
        if (!parsed.locked) {
          setLockedHovered(false);
        }
      }
    };
    window.addEventListener("storage", handleStorage);

    let active = true;
    const cleanups: Array<() => void> = [];

    void Promise.all([
      listenTauriEvent<DesktopLyricsSnapshot>(DESKTOP_LYRICS_STATE_EVENT, (next) => {
        if (!active) return;
        hasSnapshotRef.current = true;
        setSnapshot(next);
        setDisplayTimeSec(next.currentTimeSec);
      }),
      listenTauriEvent<boolean>(DESKTOP_LYRICS_LOCK_EVENT, (locked) => {
        if (!active) return;
        if (!locked) {
          setLockedHovered(false);
        }
        setSettings((prev) => {
          const next = { ...prev, locked };
          saveDesktopLyricsSettings(next);
          return next;
        });
      }),
      listenTauriEvent<boolean>(DESKTOP_LYRICS_LOCKED_HOVER_EVENT, (hovered) => {
        if (!active) return;
        setLockedHovered(hovered);
      }),
      subscribeNativeWindowBounds((bounds) => {
        if (!active) return;
        const latest = readDesktopLyricsSettings();
        saveDesktopLyricsSettings({ ...latest, bounds });
      }),
    ]).then((fns) => {
      if (!active) {
        for (const fn of fns) fn();
      } else {
        cleanups.push(...fns);
        void emitToTauriWindow("main", DESKTOP_LYRICS_COMMAND_EVENT, {
          type: "request-sync",
        } satisfies DesktopLyricsCommand);
      }
    });

    const retryId = window.setTimeout(() => {
      if (active && !hasSnapshotRef.current) {
        void emitToTauriWindow("main", DESKTOP_LYRICS_COMMAND_EVENT, {
          type: "request-sync",
        } satisfies DesktopLyricsCommand);
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(retryId);
      window.removeEventListener("storage", handleStorage);
      for (const fn of cleanups) fn();
      document.documentElement.removeAttribute("data-transparent");
    };
  }, []);

  // Local smooth interpolation for yrc word-by-word karaoke sweep while playing.
  useEffect(() => {
    if (!settings.karaoke || !snapshot.yrcLine || !snapshot.isPlaying) {
      setDisplayTimeSec(snapshot.currentTimeSec);
      return;
    }

    let rafId = 0;
    const tick = () => {
      const elapsed = Math.max(0, (Date.now() - snapshot.sentAtMs) / 1000);
      setDisplayTimeSec(snapshot.currentTimeSec + elapsed);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    settings.karaoke,
    snapshot.yrcLine,
    snapshot.isPlaying,
    snapshot.currentTimeSec,
    snapshot.sentAtMs,
  ]);

  return {
    settings,
    snapshot,
    displayTimeSec,
    lockedHovered,
    sendCommand,
    setLocked,
  };
}
