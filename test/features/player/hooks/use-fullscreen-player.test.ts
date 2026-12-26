import { afterEach, expect, it, vi } from "vite-plus/test";
import { usePlayerStore } from "@/features/player/stores/player-store";
import { useFullscreenPlayer } from "@/features/player/hooks/use-fullscreen-player";

const toggle = useFullscreenPlayer.getState().toggle;

afterEach(() => {
  if (useFullscreenPlayer.getState().open) toggle();
  usePlayerStore.setState(usePlayerStore.getInitialState());
  vi.unstubAllGlobals();
});

it("requires a current track", () => {
  toggle();
  expect(useFullscreenPlayer.getState().open).toBe(false);
});

it.each([true, false])(
  "only toggles the in-window player regardless of browser fullscreen (%s)",
  (alreadyOpen) => {
    usePlayerStore.setState({
      queue: [
        {
          id: "a",
          source: "local",
          sourceId: "a",
          title: "A",
          artists: [],
          album: "",
          durationSec: 120,
          liked: false,
          addedAt: 1,
        },
      ],
      currentIndex: 0,
      currentTime: 32,
    });
    const root = { requestFullscreen: vi.fn() };
    const exitFullscreen = vi.fn();
    const doc = {
      documentElement: root,
      fullscreenEnabled: true,
      fullscreenElement: alreadyOpen ? root : null,
      exitFullscreen,
    };
    vi.stubGlobal("document", doc);
    toggle();
    expect(useFullscreenPlayer.getState().open).toBe(true);
    toggle();
    expect(useFullscreenPlayer.getState().open).toBe(false);
    expect(root.requestFullscreen).not.toHaveBeenCalled();
    expect(exitFullscreen).not.toHaveBeenCalled();
    expect(usePlayerStore.getState()).toMatchObject({ currentTime: 32, isPlaying: false });
  },
);
