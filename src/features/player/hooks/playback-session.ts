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

const persistedTrack = z.object({
  id: z.string().min(1),
  source: z.enum(["netease", "local"]),
  sourceId: z.string().min(1),
  title: z.string(),
  artists: z.array(z.string()),
  album: z.string(),
  coverUrl: z.string().optional(),
  durationSec: z.number().nonnegative(),
  liked: z.boolean().catch(false),
  addedAt: z.number().catch(0),
});

const snapshot = z.object({
  ids: z.array(z.string()),
  playlistId: z.string().optional(),
  onlineTracks: z.record(z.string(), persistedTrack).optional(),
});
const position = z.object({ id: z.string(), seconds: z.number().nonnegative() });

export function extractOnlineTrackSnapshots(queue: Track[]): Record<string, Track> | undefined {
  const map: Record<string, Track> = {};
  let count = 0;
  for (const item of queue) {
    if (item.source !== "netease") continue;
    map[item.id] = {
      id: item.id,
      source: "netease",
      sourceId: item.sourceId,
      title: item.title,
      artists: item.artists,
      album: item.album,
      coverUrl: item.coverUrl,
      durationSec: item.durationSec,
      liked: item.liked,
      addedAt: item.addedAt,
    };
    count += 1;
  }
  return count > 0 ? map : undefined;
}

export function resolveRestoredTracks(
  ids: string[],
  dbTracks: (Track | undefined)[],
  onlineTracks?: Record<string, Track>,
): (Track | undefined)[] {
  return ids.map((id, index) => dbTracks[index] ?? onlineTracks?.[id]);
}

export function restorePosition(records: (Track | undefined)[], saved?: z.infer<typeof position>) {
  const queue = records.filter((track): track is Track => Boolean(track));
  if (!queue.length) return null;
  const index = queue.findIndex((track) => track.id === saved?.id);
  const currentIndex = Math.max(index, 0);
  const current = queue[currentIndex];
  const duration = current.durationSec;
  const currentTime =
    index >= 0 && saved && (duration <= 0 || saved.seconds < duration) ? saved.seconds : 0;
  return {
    queue,
    currentIndex,
    currentTime,
    duration,
    isPlaying: false,
    activeQuality: current.source === "local" ? (current.audioQuality ?? null) : null,
    activeOnlineLevel: null,
  };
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

function isVirtualPlaylistId(playlistId?: string): boolean {
  return Boolean(
    playlistId && (playlistId.startsWith("netease-") || playlistId.startsWith("search:")),
  );
}

export function syncPlaybackSession() {
  const stopSettingsSync = syncPlaybackSettings();
  let disposed = false;
  let lastWrite = 0;
  const initial = usePlayerStore.getState().queue;
  async function restore() {
    if (initial.length) return;
    const saved = snapshot.safeParse(JSON.parse(localStorage.getItem(queueKey) ?? "null"));
    if (!saved.success) return;
    const { ids, playlistId, onlineTracks } = saved.data;
    const progress = position.safeParse(JSON.parse(localStorage.getItem(positionKey) ?? "null"));
    const db = getEaseifyDb();
    const [dbTracks, playlist] = db
      ? await Promise.all([
          db.tracks.bulkGet(ids),
          playlistId && !isVirtualPlaylistId(playlistId) ? db.playlists.get(playlistId) : undefined,
        ])
      : [ids.map(() => undefined), undefined];
    if (disposed || usePlayerStore.getState().queue !== initial) return;
    const resolvedTracks = resolveRestoredTracks(ids, dbTracks, onlineTracks);
    const restored = restorePosition(resolvedTracks, progress.data);
    if (restored) {
      usePlayerStore.setState({
        ...restored,
        playlistId: playlist?.id ?? (isVirtualPlaylistId(playlistId) ? playlistId : undefined),
      });
    }
  }
  void restore().catch(() => console.warn("未能恢复上次播放记录"));

  function save(queueChanged = false) {
    const state = usePlayerStore.getState();
    const track = selectCurrentTrack(state);
    if (!track) return;
    lastWrite = Date.now();
    try {
      if (queueChanged) {
        const onlineTracks = extractOnlineTrackSnapshots(state.queue);
        localStorage.setItem(
          queueKey,
          JSON.stringify({
            ids: state.queue.map((item) => item.id),
            playlistId: state.playlistId,
            ...(onlineTracks ? { onlineTracks } : {}),
          }),
        );
      }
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
  const flush = () => save(true);
  window.addEventListener("pagehide", flush);
  window.addEventListener("beforeunload", flush);
  document.addEventListener("visibilitychange", flush);
  return () => {
    disposed = true;
    stopSettingsSync();
    unsubscribe();
    window.removeEventListener("pagehide", flush);
    window.removeEventListener("beforeunload", flush);
    document.removeEventListener("visibilitychange", flush);
    flush();
  };
}
