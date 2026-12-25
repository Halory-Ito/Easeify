import { useEffect, useState } from "react";
import { usePlayerStore } from "../stores/player-store";

export function watchPlayerActivity(target: EventTarget, setHidden: (hidden: boolean) => void) {
  let timer: ReturnType<typeof setTimeout>;
  let dragging = false;
  const wake = (event?: Event) => {
    if (event?.type === "pointerdown") dragging = true;
    if (event && ["pointerup", "pointercancel", "blur"].includes(event.type)) dragging = false;
    clearTimeout(timer);
    setHidden(false);
    if (!dragging) timer = setTimeout(() => setHidden(true), 5000);
  };
  const events = [
    "pointermove",
    "pointerdown",
    "pointerup",
    "pointercancel",
    "blur",
    "keydown",
    "wheel",
    "focusin",
  ];
  for (const event of events) target.addEventListener(event, wake, { passive: true });
  wake();
  return () => {
    clearTimeout(timer);
    for (const event of events) target.removeEventListener(event, wake);
  };
}

export function useIdleControls(fullscreen: boolean) {
  const playing = usePlayerStore((s) => s.isPlaying);
  const [hidden, setHidden] = useState(false);
  const mode = usePlayerStore((s) => s.controlsMode);
  const enabled = fullscreen && playing && mode === "auto";
  useEffect(() => {
    if (!enabled) {
      setHidden(false);
      return;
    }
    return watchPlayerActivity(window, setHidden);
  }, [enabled]);
  return (fullscreen && mode === "hidden") || (enabled && hidden);
}
