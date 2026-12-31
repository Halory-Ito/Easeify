import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { Side } from "./use-panel-widths";

interface PanelResizeHandleProps {
  side: Side;
  width: number;
  min: number;
  max: number;
  flush?: boolean;
  onPreview: (width?: number) => void;
  onCommit: (width: number) => void;
}

export function PanelResizeHandle({
  side,
  width,
  min,
  max,
  flush = false,
  onPreview,
  onCommit,
}: PanelResizeHandleProps) {
  const drag = useRef<{ id: number; x: number; initial: number } | null>(null);
  const direction = side === "left" ? 1 : -1;
  const clamp = (value: number) => Math.max(min, Math.min(max, Math.round(value)));
  return (
    <Button
      variant="icon"
      role="separator"
      aria-orientation="vertical"
      aria-label={side === "left" ? "调整导航栏宽度" : "调整右侧面板宽度"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      className={cn(
        "group h-auto w-2 shrink-0 cursor-col-resize touch-none self-stretch hover:bg-transparent",
        flush && "relative z-20 -mx-1 rounded-none",
        side === "left" && "hidden md:inline-flex",
      )}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, initial: width };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id === event.pointerId)
          onPreview(clamp(start.initial + direction * (event.clientX - start.x)));
      }}
      onPointerUp={(event) => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        drag.current = null;
        const next = clamp(start.initial + direction * (event.clientX - start.x));
        if (next !== start.initial) onCommit(next);
        else onPreview();
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = null;
        onPreview();
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const next = clamp(width + direction * (event.key === "ArrowRight" ? 8 : -8));
        if (next !== width) onCommit(next);
      }}
    >
      <span className="h-12 w-0.5 rounded-[var(--radius-control)] bg-brand opacity-0 transition-opacity group-hover:opacity-70 group-focus-visible:opacity-100 group-active:opacity-100" />
    </Button>
  );
}
