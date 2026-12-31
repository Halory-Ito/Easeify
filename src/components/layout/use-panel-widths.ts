import { useEffect, useState } from "react";

export type Side = "left" | "right";
type Widths = Partial<Record<Side, number>>;
const storageKey = "easeify:panel-widths";

export function parseWidths(raw: string | null): Widths {
  const widths: Widths = {};
  try {
    const saved = JSON.parse(raw ?? "{}");
    for (const side of ["left", "right"] as const) {
      if (Number.isFinite(saved?.[side]) && saved[side] > 0) widths[side] = saved[side];
    }
  } catch {
    // Ignore malformed preferences.
  }
  return widths;
}

export function panelLayout(
  viewport: number,
  left: boolean,
  right: boolean,
  widths: Widths,
  shellPadding = 16,
  splitterWidth = 8,
) {
  // Reserve the shell padding, each visible splitter and space for the main view.
  const available =
    viewport - shellPadding - (left ? splitterWidth : 0) - (right ? splitterWidth : 0);
  const leftMin = left ? 176 : 0;
  const rightMin = right ? Math.min(224, Math.max(0, available - 96)) : 0;
  const budget = Math.max(leftMin + rightMin, available - 360);
  const rightMax = right ? Math.min(560, budget - leftMin) : 0;
  const rightWidth = Math.min(
    rightMax,
    Math.max(rightMin, widths.right ?? (viewport < 1024 ? 320 : 360)),
  );
  const leftMax = left ? Math.min(420, budget - rightWidth) : 0;
  const leftWidth = Math.min(leftMax, Math.max(leftMin, widths.left ?? 248));
  return {
    left: { width: leftWidth, min: leftMin, max: leftMax },
    right: { width: rightWidth, min: rightMin, max: rightMax },
  };
}

export function usePanelWidths(fullscreen: boolean, showRight: boolean, flush = false) {
  const [viewport, setViewport] = useState(1200);
  const [widths, setWidths] = useState<Widths>({});
  const [preview, setPreview] = useState<Widths>();
  useEffect(() => {
    try {
      setWidths(parseWidths(localStorage.getItem(storageKey)));
    } catch {
      // Storage can be disabled in the webview.
    }
    const measure = () => setViewport(window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const layout = panelLayout(
    viewport,
    !fullscreen && viewport >= 768,
    showRight,
    {
      ...widths,
      ...preview,
    },
    flush ? 0 : 16,
    flush ? 0 : 8,
  );
  function handle(side: Side) {
    return {
      side,
      ...layout[side],
      onPreview: (width?: number) =>
        setPreview(width === undefined ? undefined : { [side]: width }),
      onCommit(width: number) {
        setPreview(undefined);
        const next = { ...widths, [side]: width };
        setWidths(next);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Retain the new widths for this session.
        }
      },
    };
  }
  return { left: handle("left"), right: handle("right"), dragging: !!preview };
}
