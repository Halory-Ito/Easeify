import { useCallback, useEffect, useState } from "react";
import { setNativeWindowDecorations } from "@/lib/tauri";

export type TitleBarMode = "native" | "custom" | "hidden";

const TITLEBAR_STORAGE_KEY = "easeify:titlebar-mode";
const TITLEBAR_EVENT = "easeify:titlebar-change";
const DEFAULT_TITLEBAR_MODE: TitleBarMode = "hidden";

function readStoredTitleBarMode(): TitleBarMode {
  if (typeof window === "undefined") return DEFAULT_TITLEBAR_MODE;
  try {
    const raw = window.localStorage.getItem(TITLEBAR_STORAGE_KEY);
    if (raw === "native" || raw === "custom" || raw === "hidden") {
      return raw;
    }
  } catch {
    // Ignore restricted storage errors
  }
  return DEFAULT_TITLEBAR_MODE;
}

function saveTitleBarMode(mode: TitleBarMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TITLEBAR_STORAGE_KEY, mode);
  } catch {
    // Ignore restricted storage errors
  }
}

async function applyTitleBarMode(mode: TitleBarMode): Promise<void> {
  try {
    await setNativeWindowDecorations(mode === "native");
  } catch {
    // Ignore decoration toggle failures outside desktop runtime
  }
}

export function useTitleBarSync(): void {
  useEffect(() => {
    const sync = () => {
      void applyTitleBarMode(readStoredTitleBarMode());
    };
    sync();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === TITLEBAR_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(TITLEBAR_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(TITLEBAR_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

export function useTitleBarMode(): {
  mode: TitleBarMode;
  setMode: (next: TitleBarMode) => void;
} {
  const [mode, setModeState] = useState<TitleBarMode>(() => readStoredTitleBarMode());

  useEffect(() => {
    const sync = () => {
      setModeState(readStoredTitleBarMode());
    };
    sync();
    window.addEventListener(TITLEBAR_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(TITLEBAR_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setMode = useCallback((next: TitleBarMode) => {
    saveTitleBarMode(next);
    setModeState(next);
    void applyTitleBarMode(next);
    window.dispatchEvent(new Event(TITLEBAR_EVENT));
  }, []);

  return { mode, setMode };
}
