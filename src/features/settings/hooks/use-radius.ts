import { useCallback, useEffect, useState } from "react";

export type RadiusPreset = "none" | "sm" | "md" | "pill";

const RADIUS_STORAGE_KEY = "easeify:radius";
const RADIUS_EVENT = "easeify:radius-change";
const DEFAULT_RADIUS_PRESET: RadiusPreset = "pill";

function readStoredRadius(): RadiusPreset {
  if (typeof window === "undefined") return DEFAULT_RADIUS_PRESET;
  try {
    const raw = window.localStorage.getItem(RADIUS_STORAGE_KEY);
    if (raw === "none" || raw === "sm" || raw === "md" || raw === "pill") {
      return raw;
    }
  } catch {
    // Ignore restricted storage errors
  }
  return DEFAULT_RADIUS_PRESET;
}

function saveRadius(preset: RadiusPreset): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RADIUS_STORAGE_KEY, preset);
  } catch {
    // Ignore restricted storage errors
  }
}

function applyRadiusToDocument(preset: RadiusPreset): void {
  if (typeof document === "undefined") return;
  if (preset === "pill") {
    delete document.documentElement.dataset.radius;
  } else {
    document.documentElement.dataset.radius = preset;
  }
}

export function useRadiusSync(): void {
  useEffect(() => {
    const sync = () => {
      applyRadiusToDocument(readStoredRadius());
    };
    sync();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === RADIUS_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(RADIUS_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(RADIUS_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

export function useRadius(): {
  preset: RadiusPreset;
  setRadius: (next: RadiusPreset) => void;
} {
  const [preset, setPreset] = useState<RadiusPreset>(() => readStoredRadius());

  useEffect(() => {
    const sync = () => {
      const stored = readStoredRadius();
      setPreset(stored);
      applyRadiusToDocument(stored);
    };
    sync();
    window.addEventListener(RADIUS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(RADIUS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setRadius = useCallback((next: RadiusPreset) => {
    saveRadius(next);
    setPreset(next);
    applyRadiusToDocument(next);
    window.dispatchEvent(new Event(RADIUS_EVENT));
  }, []);

  return { preset, setRadius };
}
