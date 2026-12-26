import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

export interface ContextMenuProps {
  position: { x: number; y: number } | null;
  items: ContextMenuItem[];
  onClose: () => void;
}

export function ContextMenu({ position, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(position);

  useLayoutEffect(() => {
    if (!position) {
      setCoords(null);
      return;
    }
    const menu = menuRef.current;
    if (!menu) {
      setCoords(position);
      return;
    }
    const rect = menu.getBoundingClientRect();
    const padding = 8;
    const clampedX = Math.min(position.x, window.innerWidth - rect.width - padding);
    const clampedY = Math.min(position.y, window.innerHeight - rect.height - padding);
    setCoords({
      x: Math.max(padding, clampedX),
      y: Math.max(padding, clampedY),
    });
  }, [position, items.length]);

  useEffect(() => {
    if (!position) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const handleDismiss = () => onClose();

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleDismiss);
    window.addEventListener("resize", handleDismiss);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleDismiss);
      window.removeEventListener("resize", handleDismiss);
    };
  }, [position, onClose]);

  if (!position || items.length === 0 || typeof document === "undefined") return null;

  const left = coords?.x ?? position.x;
  const top = coords?.y ?? position.y;

  // Escape isolated page layers and transformed virtual rows.
  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      onContextMenu={(event) => event.preventDefault()}
      style={{ left: `${left}px`, top: `${top}px` }}
      className="fixed z-50 max-h-[calc(100dvh-16px)] w-max min-w-[min(176px,100vw-16px)] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-[var(--radius-overlay)] bg-bg-overlay p-1.5 shadow-[var(--shadow-heavy)]"
    >
      {items.map((item) => (
        <div key={item.id}>
          {item.dividerBefore ? <div className="my-1 h-px bg-border-dark/50" /> : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              item.onSelect();
            }}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-left text-[0.8125rem] font-medium transition-colors",
              item.destructive
                ? "text-negative hover:bg-bg-interactive"
                : "text-text-base hover:bg-bg-interactive",
            )}
          >
            {item.icon ? <span className="shrink-0 opacity-85">{item.icon}</span> : null}
            <span>{item.label}</span>
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
