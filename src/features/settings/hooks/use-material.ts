import { useEffect } from "react";
import { create } from "zustand";

export const materials = {
  auto: "自动",
  solid: "纯色",
  translucent: "半透明",
  glass: "毛玻璃",
} as const;
export type Material = keyof typeof materials;
const storageKey = "easeify:material";

export function parseMaterial(value: string | null): Material {
  return value && Object.hasOwn(materials, value) ? (value as Material) : "auto";
}

export function resolveMaterial(preference: Material, wallpaper: boolean) {
  if (preference !== "auto") return preference;
  return wallpaper ? "adaptive" : "solid";
}

export const useMaterial = create<{ preference: Material; select: (value: Material) => void }>(
  (set) => ({
    preference: "auto",
    select(preference) {
      set({ preference });
      try {
        localStorage.setItem(storageKey, preference);
      } catch {
        // Keep the selection for this session when storage is unavailable.
      }
    },
  }),
);

export function useMaterialSync(wallpaper: boolean) {
  const preference = useMaterial((state) => state.preference);
  const resolved = resolveMaterial(preference, wallpaper);
  useEffect(() => {
    try {
      useMaterial.setState({ preference: parseMaterial(localStorage.getItem(storageKey)) });
    } catch {
      // Fall back to automatic material.
    }
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null)
        useMaterial.setState({ preference: parseMaterial(event.newValue) });
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  // Portals render outside the shell, so publish the resolved tokens at the document root.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.material = resolved;
    return () => {
      delete root.dataset.material;
    };
  }, [resolved]);
}
