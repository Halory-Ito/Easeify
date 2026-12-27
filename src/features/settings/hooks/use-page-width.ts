import { create } from "zustand";
import { persist } from "zustand/middleware";

export const PAGE_WIDTHS = [
  { label: "窄", value: "narrow", width: "max(70%, 40% + 360px)" },
  { label: "较窄", value: "compact", width: "max(80%, 60% + 240px)" },
  { label: "较宽", value: "roomy", width: "max(90%, 80% + 120px)" },
  { label: "宽", value: "wide", width: "100%" },
] as const;
type PageWidth = (typeof PAGE_WIDTHS)[number]["value"];
export const usePageWidth = create<{ mode: PageWidth; setMode: (mode: PageWidth) => void }>()(
  persist((set) => ({ mode: "wide", setMode: (mode) => set({ mode }) }), {
    name: "easeify:page-width",
    partialize: ({ mode }) => ({ mode }),
  }),
);
export function usePageContentWidth() {
  const mode = usePageWidth((state) => state.mode);
  const width = PAGE_WIDTHS.find((item) => item.value === mode)?.width ?? "100%";
  return "min(100%, " + width + ")";
}
