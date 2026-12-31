import { useEffect } from "react";
import { create } from "zustand";

const STORAGE_KEY = "easeify:shell-padding";

export function parseRemoveShellPadding(value: string | null): boolean {
  return value === "true";
}

export const useShellPadding = create<{
  removePadding: boolean;
  setRemovePadding: (removePadding: boolean) => void;
}>((set) => ({
  removePadding: false,
  setRemovePadding(removePadding) {
    set({ removePadding });
    try {
      localStorage.setItem(STORAGE_KEY, String(removePadding));
    } catch {
      // Keep the active preference in memory when storage is unavailable.
    }
  },
}));

export function useShellPaddingSync(): boolean {
  const removePadding = useShellPadding((state) => state.removePadding);

  useEffect(() => {
    try {
      useShellPadding.setState({
        removePadding: parseRemoveShellPadding(localStorage.getItem(STORAGE_KEY)),
      });
    } catch {
      // Use the default layout without browser storage.
    }

    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        useShellPadding.setState({
          removePadding: parseRemoveShellPadding(event.newValue),
        });
      }
    };

    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  return removePadding;
}
