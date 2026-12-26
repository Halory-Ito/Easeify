import { expect, it, vi } from "vite-plus/test";
import type { Track } from "@/lib/db/db";
import { usePlayerStore } from "@/features/player/stores/player-store";
import {
  extractOnlineTrackSnapshots,
  resolveRestoredTracks,
  restorePosition,
  syncPlaybackSettings,
} from "@/features/player/hooks/playback-session";

it("upgrades volume-only settings and restores player preferences without autoplay", () => {
  const initial = usePlayerStore.getState();
  let saved = JSON.stringify({ volume: 0.42, muted: false });
  vi.stubGlobal("localStorage", {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      saved = value;
    },
  });
  let stop = syncPlaybackSettings();
  try {
    expect(usePlayerStore.getState().volume).toBe(0.42);
    expect(usePlayerStore.getState().controlsMode).toBe("auto");
    initial.cycleControlsMode();
    expect(usePlayerStore.getState().controlsMode).toBe("always");
    initial.cycleControlsMode();
    initial.toggleShuffle();
    initial.cycleRepeatMode();
    initial.toggleQueue();
    usePlayerStore.setState({ lyricLayers: ["原", "译", "音"], isPlaying: true });
    initial.setVolume(0.37);
    initial.toggleMute();
    stop();
    usePlayerStore.setState(initial);
    stop = syncPlaybackSettings();
    expect(usePlayerStore.getState()).toMatchObject({
      volume: 0.37,
      muted: true,
      shuffle: true,
      repeatMode: "all",
      controlsMode: "hidden",
      panel: "queue",
      lyricLayers: ["原", "译", "音"],
      isPlaying: false,
    });
    initial.cycleControlsMode();
    expect(usePlayerStore.getState().controlsMode).toBe("auto");
    initial.toggleMute();
    expect(usePlayerStore.getState()).toMatchObject({ volume: 0.37, muted: false });
  } finally {
    stop();
    usePlayerStore.setState(initial);
    vi.unstubAllGlobals();
  }
});

function track(id: string): Track {
  return {
    id,
    source: "local",
    sourceId: id,
    title: id,
    artists: [],
    album: "",
    durationSec: 90,
    liked: false,
    addedAt: 1,
  };
}

it("restores the selected song paused in queue order after missing entries", () => {
  const queue = [track("a"), track("b")];
  expect(restorePosition([undefined, ...queue], { id: "b", seconds: 32 })).toEqual({
    queue,
    currentIndex: 1,
    currentTime: 32,
    duration: 90,
    isPlaying: false,
    activeQuality: null,
    activeOnlineLevel: null,
  });
});

it("snapshots and restores online tracks even when absent from Dexie", () => {
  const local = track("local:1");
  const online: Track = {
    id: "netease:4875306",
    source: "netease",
    sourceId: "4875306",
    title: "Merry Christmas Mr. Lawrence",
    artists: ["坂本龍一"],
    album: "Merry Christmas Mr. Lawrence",
    coverUrl: "https://p1.music.126.net/cover.jpg",
    durationSec: 276,
    liked: false,
    addedAt: 1,
  };
  const snapshots = extractOnlineTrackSnapshots([local, online]);
  expect(snapshots).toEqual({ [online.id]: online });

  const resolved = resolveRestoredTracks([local.id, online.id], [local, undefined], snapshots);
  expect(restorePosition(resolved, { id: online.id, seconds: 44 })).toEqual({
    queue: [local, online],
    currentIndex: 1,
    currentTime: 44,
    duration: 276,
    isPlaying: false,
    activeQuality: null,
    activeOnlineLevel: null,
  });
});
it("drops stale progress when a track is deleted or finished", () => {
  expect(restorePosition([track("a")], { id: "b", seconds: 32 })?.currentTime).toBe(0);
  expect(restorePosition([track("a")], { id: "a", seconds: 90 })?.currentTime).toBe(0);
  expect(restorePosition([undefined])).toBeNull();
});
