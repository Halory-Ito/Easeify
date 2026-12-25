import { audioEngine } from "../lib/audio-engine";
import { usePlayerStore } from "../stores/player-store";

export function usePlaybackQueue() {
  const queue = usePlayerStore((s) => s.queue);
  const index = usePlayerStore((s) => s.currentIndex);
  const playing = usePlayerStore((s) => s.isPlaying);
  const close = usePlayerStore((s) => s.toggleQueue);
  function select(next: number) {
    const state = usePlayerStore.getState();
    if (next !== state.currentIndex) {
      state.setQueue(state.queue, next, state.playlistId);
      return;
    }
    if (state.isPlaying) audioEngine.pause();
    else audioEngine.play();
    state.togglePlay();
  }
  return { queue, index, playing, close, select };
}
