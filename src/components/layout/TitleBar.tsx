import { Copy, Disc3, Minus, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTitleBarMode } from "@/features/settings/hooks/use-titlebar";
import {
  closeNativeWindow,
  isNativeWindowMaximized,
  isTauriRuntime,
  minimizeNativeWindow,
  subscribeNativeWindowResize,
  toggleMaximizeNativeWindow,
} from "@/lib/tauri";
import { cn } from "@/lib/utils";

const HOTZONE_HEIGHT_PX = 16;
const HOTZONE_WIDTH_PX = 140;
const AUTO_HIDE_DELAY_MS = 350;

/**
 * Tauri desktop title bar renderer supporting three user-configurable modes:
 * - `native`: OS native title bar (`decorations: true`), renders nothing here.
 * - `custom`: compact built-in draggable title bar with integrated window controls.
 * - `hidden`: frameless layout with an invisible top drag strip and auto-hiding floating top-right controls.
 */
export function TitleBar() {
  const { mode } = useTitleBarMode();
  const [visible, setVisible] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const hoveringControlsRef = useRef(false);
  const focusedControlsRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    setVisible(true);

    let unlisten: (() => void) | undefined;
    let active = true;

    void isNativeWindowMaximized().then((value) => {
      if (active) setMaximized(value);
    });

    void subscribeNativeWindowResize((nextMaximized) => {
      if (active) setMaximized(nextMaximized);
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!visible || mode !== "hidden") {
      setControlsVisible(false);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      return;
    }

    const clearHideTimer = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };

    const scheduleHide = () => {
      if (hoveringControlsRef.current || focusedControlsRef.current) return;
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (!hoveringControlsRef.current && !focusedControlsRef.current) {
          setControlsVisible(false);
        }
        hideTimerRef.current = null;
      }, AUTO_HIDE_DELAY_MS);
    };

    const handlePointerMove = (event: PointerEvent) => {
      const inTopRightHotzone =
        event.clientY <= HOTZONE_HEIGHT_PX && event.clientX >= window.innerWidth - HOTZONE_WIDTH_PX;

      if (inTopRightHotzone) {
        clearHideTimer();
        setControlsVisible(true);
      } else {
        scheduleHide();
      }
    };

    const handleWindowLeave = () => {
      hoveringControlsRef.current = false;
      scheduleHide();
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", handleWindowLeave);

    return () => {
      clearHideTimer();
      window.removeEventListener("pointermove", handlePointerMove);
      document.documentElement.removeEventListener("mouseleave", handleWindowLeave);
    };
  }, [visible, mode]);

  if (!visible || mode === "native") return null;

  const handleToggleMaximize = async () => {
    const next = await toggleMaximizeNativeWindow();
    setMaximized(next);
  };

  if (mode === "custom") {
    return (
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-border-dark/30 bg-bg-base pl-3 select-none">
        <div
          data-tauri-drag-region
          onDoubleClick={() => void handleToggleMaximize()}
          className="flex h-full min-w-0 flex-1 items-center gap-2"
        >
          <span className="pointer-events-none flex h-4.5 w-4.5 items-center justify-center rounded-full bg-brand text-on-brand">
            <Disc3 className="h-3 w-3" />
          </span>
          <span className="pointer-events-none truncate font-[family-name:var(--font-title)] text-[0.75rem] font-bold tracking-tight text-text-secondary">
            Easeify
          </span>
        </div>

        <div className="flex h-full items-stretch">
          <button
            type="button"
            aria-label="最小化"
            onClick={() => void minimizeNativeWindow()}
            className="flex w-11 cursor-pointer items-center justify-center text-text-muted transition-colors hover:bg-bg-interactive hover:text-text-base"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label={maximized ? "还原窗口" : "最大化"}
            onClick={() => void handleToggleMaximize()}
            className="flex w-11 cursor-pointer items-center justify-center text-text-muted transition-colors hover:bg-bg-interactive hover:text-text-base"
          >
            {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
          </button>

          <button
            type="button"
            aria-label="关闭窗口"
            onClick={() => void closeNativeWindow()}
            className="flex w-11 cursor-pointer items-center justify-center text-text-muted transition-colors hover:bg-negative hover:text-on-negative"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>
    );
  }

  return (
    <>
      {/* Invisible top-edge drag strip so the frameless window remains easy to move */}
      <div
        data-tauri-drag-region
        onDoubleClick={() => void handleToggleMaximize()}
        className={cn(
          "fixed top-0 left-0 z-30 h-5 select-none",
          controlsVisible ? "right-[124px]" : "right-0",
        )}
      />

      {/* Auto-hiding floating top-right window controls */}
      <div
        onMouseEnter={() => {
          hoveringControlsRef.current = true;
          if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
          }
          setControlsVisible(true);
        }}
        onMouseLeave={() => {
          hoveringControlsRef.current = false;
          if (!focusedControlsRef.current) {
            if (hideTimerRef.current !== null) {
              window.clearTimeout(hideTimerRef.current);
            }
            hideTimerRef.current = window.setTimeout(() => {
              if (!hoveringControlsRef.current && !focusedControlsRef.current) {
                setControlsVisible(false);
              }
              hideTimerRef.current = null;
            }, AUTO_HIDE_DELAY_MS);
          }
        }}
        onFocusCapture={() => {
          focusedControlsRef.current = true;
          setControlsVisible(true);
        }}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            focusedControlsRef.current = false;
            if (!hoveringControlsRef.current) {
              setControlsVisible(false);
            }
          }
        }}
        className={cn(
          "fixed top-1.5 right-2.5 z-40 flex items-center gap-0.5 rounded-full bg-bg-base/80 p-0.5 shadow-[var(--shadow-medium)] backdrop-blur-md transition-all duration-200 ease-out select-none",
          controlsVisible
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-1 opacity-0",
        )}
      >
        <button
          type="button"
          aria-label="最小化"
          onClick={() => void minimizeNativeWindow()}
          className="flex h-7 w-8 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors hover:bg-bg-interactive hover:text-text-base"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          aria-label={maximized ? "还原窗口" : "最大化"}
          onClick={() => void handleToggleMaximize()}
          className="flex h-7 w-8 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors hover:bg-bg-interactive hover:text-text-base"
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>

        <button
          type="button"
          aria-label="关闭窗口"
          onClick={() => void closeNativeWindow()}
          className="flex h-7 w-8 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors hover:bg-negative hover:text-on-negative"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  );
}
