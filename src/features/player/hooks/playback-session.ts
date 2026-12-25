import { z } from "zod";
import { getEaseifyDb, type Track } from "@/lib/db/db";
import { controlsModes, selectCurrentTrack, usePlayerStore } from "../stores/player-store";
import { layers } from "../utils/lyric-layers";

const queueKey = "easeify:playback-queue";
const positionKey = "easeify:playback-position";
// Keep the original storage key so existing volume settings survive the upgrade.
const settingsKey = "easeify:playback-volume";
const settings = z.object({
  volume: z.number().min(0).max(1),
  muted: z.boolean(),
  shuffle: z.boolean().catch(false),
  controlsMode: z.enum(controlsModes).catch("auto"),
  repeatMode: z.enum(["off", "all", "one"]).catch("off"),
  panel: z.enum(["lyrics", "queue"]).nullable().catch(null),
  lyricLayers: z.array(z.enum(layers)).min(1).max(layers.length).catch(["原"]),
});
const snapshot = z.object({ ids: z.array(z.string()), playlistId: z.string().optional() });
const position = z.object({ id: z.string(), seconds: z.number().nonnegative() });

export function restorePosition(records: (Track | undefined)[], saved?: z.infer<typeof position>) {
  const queue = records.filter((track): track is Track => Boolean(track));
  if (!queue.length) return null;
  const index = queue.findIndex((track) => track.id === saved?.id);
  const currentIndex = Math.max(index, 0);
  const duration = queue[currentIndex].durationSec;
  const currentTime = index >= 0 && saved && saved.seconds < duration ? saved.seconds : 0;
  return { queue, currentIndex, currentTime, duration, isPlaying: false };
}

export function syncPlaybackSettings() {
  try {
    const saved = settings.safeParse(JSON.parse(localStorage.getItem(settingsKey) ?? "null"));
    if (saved.success) usePlayerStore.setState(saved.data);
  } catch {
    // Keep the defaults if storage is unavailable or malformed.
  }
  return usePlayerStore.subscribe((state, previous) => {
    const { volume, muted, shuffle, repeatMode, controlsMode, panel, lyricLayers } = state;
    if (
      volume === previous.volume &&
      muted === previous.muted &&
      shuffle === previous.shuffle &&
      repeatMode === previous.repeatMode &&
      controlsMode === previous.controlsMode &&
      panel === previous.panel &&
      lyricLayers === previous.lyricLayers
    )
      return;
    try {
      localStorage.setItem(
        settingsKey,
        JSON.stringify({ volume, muted, shuffle, repeatMode, controlsMode, panel, lyricLayers }),
      );
    } catch {
      // Controls still work without persistent storage.
    }
  });
}

export function syncPlaybackSession() {
  const stopSettingsSync = syncPlaybackSettings();
  let disposed = false;
  let lastWrite = 0;
  const initial = usePlayerStore.getState().queue;
  async function restore() {
    if (initial.length) return;
    const db = getEaseifyDb();
    const saved = snapshot.safeParse(JSON.parse(localStorage.getItem(queueKey) ?? "null"));
    if (!db || !saved.success) return;
    const { ids, playlistId } = saved.data;
    const progress = position.safeParse(JSON.parse(localStorage.getItem(positionKey) ?? "null"));
    const [tracks, playlist] = await Promise.all([
      db.tracks.bulkGet(ids),
      playlistId ? db.playlists.get(playlistId) : undefined,
    ]);
    if (disposed || usePlayerStore.getState().queue !== initial) return;
    const restored = restorePosition(tracks, progress.data);
    if (restored) usePlayerStore.setState({ ...restored, playlistId: playlist?.id });
  }
  void restore().catch(() => console.warn("未能恢复上次播放记录"));

  function save(queueChanged = false) {
    const state = usePlayerStore.getState();
    const track = selectCurrentTrack(state);
    if (!track) return;
    lastWrite = Date.now();
    try {
      if (queueChanged)
        localStorage.setItem(
          queueKey,
          JSON.stringify({ ids: state.queue.map((item) => item.id), playlistId: state.playlistId }),
        );
      localStorage.setItem(
        positionKey,
        JSON.stringify({ id: track.id, seconds: state.currentTime }),
      );
    } catch {
      // Storage may be unavailable or full. Playback must remain usable.
    }
  }
  const unsubscribe = usePlayerStore.subscribe((state, previous) => {
    if (state.queue !== previous.queue || state.playlistId !== previous.playlistId) save(true);
    else if (
      state.currentIndex !== previous.currentIndex ||
      state.isPlaying !== previous.isPlaying ||
      (state.currentTime !== previous.currentTime &&
        (!state.isPlaying || Date.now() - lastWrite >= 5000))
    )
      save();
  });
  const flush = () => save();
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", flush);
  return () => {
    disposed = true;
    stopSettingsSync();
    unsubscribe();
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", flush);
    flush();
  };
}
