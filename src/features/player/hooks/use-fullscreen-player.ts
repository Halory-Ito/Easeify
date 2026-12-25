import { useEffect } from "react";
import { create } from "zustand";
import { selectCurrentTrack, usePlayerStore } from "../stores/player-store";

interface FullscreenState {
  open: boolean;
  toggle: () => void;
}

export const useFullscreenPlayer = create<FullscreenState>((set, get) => ({
  open: false,
  toggle() {
    if (get().open) {
      set({ open: false });
    } else if (selectCurrentTrack(usePlayerStore.getState())) {
      set({ open: true });
    }
  },
}));

export function useFullscreenControls() {
  const { open, toggle } = useFullscreenPlayer();
  const hasTrack = usePlayerStore((s) => Boolean(selectCurrentTrack(s)));
  useEffect(() => {
    if (!open) return;
    if (!hasTrack) {
      toggle();
      return;
    }
    function close() {
      if (useFullscreenPlayer.getState().open) toggle();
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
    };
  }, [open, hasTrack, toggle]);
  return open;
}
