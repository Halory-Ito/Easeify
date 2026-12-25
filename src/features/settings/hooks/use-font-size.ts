import { useCallback, useEffect, useRef, useState } from "react";
import {
  clampUiFontSize,
  computeRootFontSizePx,
  DEFAULT_UI_FONT_SIZE,
  FONT_SIZE_DEBOUNCE_MS,
} from "@/features/settings/utils/font-size";

const FONT_SIZE_STORAGE_KEY = "easeify:font-size";
const FONT_SIZE_EVENT = "easeify:font-size-change";

function readStoredFontSize(): number {
  if (typeof window === "undefined") return DEFAULT_UI_FONT_SIZE;
  try {
    const raw = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_FONT_SIZE;
    return clampUiFontSize(Number(raw));
  } catch {
    return DEFAULT_UI_FONT_SIZE;
  }
}

function saveFontSize(size: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(size));
  } catch {
    // Ignore restricted storage errors
  }
}

function applyFontSizeToDocument(uiFontSizePx: number): void {
  if (typeof document === "undefined") return;
  const clamped = clampUiFontSize(uiFontSizePx);
  if (clamped === DEFAULT_UI_FONT_SIZE) {
    document.documentElement.style.removeProperty("font-size");
    return;
  }
  document.documentElement.style.fontSize = `${computeRootFontSizePx(clamped)}px`;
}

export function useFontSizeSync(): void {
  useEffect(() => {
    const sync = () => {
      applyFontSizeToDocument(readStoredFontSize());
    };
    sync();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === FONT_SIZE_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(FONT_SIZE_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(FONT_SIZE_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

/**
 * Manages UI font-size state with immediate slider feedback and debounced DOM/storage commits
 * to prevent layout thrashing during rapid dragging.
 */
export function useFontSize(): {
  fontSize: number;
  setFontSize: (next: number) => void;
  resetFontSize: () => void;
} {
  const [fontSize, setFontSizeState] = useState<number>(() => readStoredFontSize());
  const debounceTimerRef = useRef<number | null>(null);
  const pendingValueRef = useRef<number | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingValueRef.current = null;
  }, []);

  const commitFontSize = useCallback((clamped: number) => {
    saveFontSize(clamped);
    applyFontSizeToDocument(clamped);
    window.dispatchEvent(new Event(FONT_SIZE_EVENT));
  }, []);

  useEffect(() => {
    const sync = () => {
      const stored = readStoredFontSize();
      setFontSizeState(stored);
      applyFontSizeToDocument(stored);
    };
    sync();

    window.addEventListener(FONT_SIZE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      const pending = pendingValueRef.current;
      clearPendingTimer();
      if (pending !== null) {
        commitFontSize(pending);
      }
      window.removeEventListener(FONT_SIZE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [clearPendingTimer, commitFontSize]);

  const setFontSize = useCallback(
    (next: number) => {
      const clamped = clampUiFontSize(next);
      setFontSizeState(clamped);
      clearPendingTimer();
      pendingValueRef.current = clamped;
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        pendingValueRef.current = null;
        commitFontSize(clamped);
      }, FONT_SIZE_DEBOUNCE_MS);
    },
    [clearPendingTimer, commitFontSize],
  );

  const resetFontSize = useCallback(() => {
    clearPendingTimer();
    setFontSizeState(DEFAULT_UI_FONT_SIZE);
    commitFontSize(DEFAULT_UI_FONT_SIZE);
  }, [clearPendingTimer, commitFontSize]);

  return {
    fontSize,
    setFontSize,
    resetFontSize,
  };
}
