import { useEffect } from "react";
import { create } from "zustand";

export const cardStyles = {
  elevated: "浮起式",
  borderless: "无底色",
  cover: "纯封面",
  overlay: "文字叠加",
  glass: "毛玻璃",
  horizontal: "横向",
} as const;
export type CardStyle = keyof typeof cardStyles;
const key = "easeify:card-style";

export function parseCardStyle(value: string | null): CardStyle {
  return value && Object.hasOwn(cardStyles, value) ? (value as CardStyle) : "elevated";
}

export const useCardStyle = create<{ style: CardStyle; select: (style: CardStyle) => void }>(
  (set) => ({
    style: "elevated",
    select(style) {
      set({ style });
      try {
        localStorage.setItem(key, style);
      } catch {
        // Keep the active preference in memory when storage is unavailable.
      }
    },
  }),
);

export function useCardStyleSync() {
  const style = useCardStyle((state) => state.style);
  useEffect(() => {
    try {
      useCardStyle.setState({ style: parseCardStyle(localStorage.getItem(key)) });
    } catch {
      // Use the default layout without browser storage.
    }
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null)
        useCardStyle.setState({ style: parseCardStyle(event.newValue) });
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return style;
}
