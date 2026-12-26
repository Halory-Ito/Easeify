import { type RefObject, useEffect, useState } from "react";
import { useCardStyle } from "@/features/settings/hooks/use-card-style";

/**
 * Computes responsive column counts matching `media-grid` rules across all card styles.
 */
export function resolveGridColumns(
  containerWidth: number,
  viewportWidth: number,
  isHorizontal: boolean,
): number {
  if (isHorizontal) {
    if (containerWidth <= 0) return 1;
    // Matches `repeat(auto-fill, minmax(min(100%, 280px), 1fr))` with 16px gap
    return Math.max(1, Math.floor((containerWidth + 16) / 296));
  }
  if (viewportWidth >= 1024) return 5;
  if (viewportWidth >= 640) return 3;
  return 2;
}

export function useGridColumns(containerRef: RefObject<HTMLElement | null>) {
  const { style: cardStyle } = useCardStyle();
  const isHorizontal = cardStyle === "horizontal";
  const [columns, setColumns] = useState(5);

  useEffect(() => {
    const node = containerRef.current;
    const measure = () => {
      const width = node?.clientWidth ?? 0;
      const viewport = typeof window !== "undefined" ? window.innerWidth : 1200;
      setColumns(resolveGridColumns(width, viewport, isHorizontal));
    };

    measure();
    window.addEventListener("resize", measure);
    let observer: ResizeObserver | undefined;
    if (node && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(node);
    }

    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [containerRef, isHorizontal]);

  return { columns, cardStyle };
}
