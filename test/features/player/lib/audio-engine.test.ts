import { afterEach, expect, it, vi } from "vite-plus/test";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("shares one lazy audio element across module reloads and yields to another window", async () => {
  const instances: FakeAudio[] = [];
  class FakeAudio extends EventTarget {
    paused = true;
    constructor() {
      super();
      instances.push(this);
    }
    pause() {
      this.paused = true;
    }
  }
  const host = new EventTarget();
  const storage = new Map<string, string>();
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  vi.stubGlobal("window", host);
  const { audioEngine } = await import("@/features/player/lib/audio-engine");
  expect(instances).toHaveLength(0);
  audioEngine.setVolume(0.5, false);
  vi.resetModules();
  const reloaded = await import("@/features/player/lib/audio-engine");
  expect(reloaded.audioEngine).toBe(audioEngine);
  reloaded.audioEngine.setVolume(0.8, false);
  expect(instances).toHaveLength(1);
  const audio = instances[0];
  audio.paused = false;
  audio.dispatchEvent(new Event("play"));
  const key = "easeify:playback-owner";
  expect(storage.has(key)).toBe(true);
  function notify() {
    host.dispatchEvent(Object.assign(new Event("storage"), { key, newValue: "other" }));
  }
  notify();
  expect(audio.paused).toBe(false);
  storage.set(key, "other");
  notify();
  expect(audio.paused).toBe(true);
});
