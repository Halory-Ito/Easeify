import { beforeEach, describe, expect, it } from "vite-plus/test";
import type { Track } from "@/lib/db/db";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";

const trackA: Track = {
  id: "local:a",
  source: "local",
  sourceId: "local:a",
  title: "Track A",
  artists: ["Artist"],
  album: "Album",
  durationSec: 200,
  audioQuality: { tier: "hq", badge: "HQ", format: "MP3", lossless: false, bitrateKbps: 320 },
  liked: false,
  addedAt: 1,
};

const trackAFlac: Track = {
  ...trackA,
  id: "local:a-flac",
  sourceId: "local:a-flac",
  audioQuality: { tier: "lossless", badge: "SQ", format: "FLAC", lossless: true, bitrateKbps: 950 },
};

const trackB: Track = {
  ...trackA,
  id: "local:b",
  sourceId: "local:b",
  title: "Track B",
};

describe("player-store quality switching", () => {
  beforeEach(() => {
    usePlayerStore.setState({
      queue: [],
      currentIndex: -1,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      activeQuality: null,
      streamRevision: 0,
      playbackError: null,
    });
  });

  it("replaces current track in place while preserving queue and playback position", () => {
    const store = usePlayerStore.getState();
    store.setQueue([trackA, trackB], 0);
    store.setCurrentTime(44);

    store.replaceCurrentTrack(trackAFlac, { preserveTime: true });

    const next = usePlayerStore.getState();
    expect(selectCurrentTrack(next)?.id).toBe("local:a-flac");
    expect(next.queue.map((t) => t.id)).toEqual(["local:a-flac", "local:b"]);
    expect(next.currentTime).toBe(44);
    expect(next.activeQuality?.badge).toBe("SQ");
    expect(next.isPlaying).toBe(true);
  });

  it("increments streamRevision when forcing reload for online quality switch", () => {
    const online: Track = {
      ...trackA,
      id: "netease:42",
      source: "netease",
      sourceId: "42",
      audioQuality: undefined,
    };
    const store = usePlayerStore.getState();
    store.playTrack(online);
    store.setCurrentTime(88);

    store.replaceCurrentTrack(online, { preserveTime: true, forceReload: true });

    const next = usePlayerStore.getState();
    expect(next.streamRevision).toBe(1);
    expect(next.currentTime).toBe(88);
    expect(next.activeQuality).toBeNull();
  });
});
