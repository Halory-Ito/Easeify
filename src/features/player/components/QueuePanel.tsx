import { AudioLines, Pause, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useShellPadding } from "@/features/settings/hooks/use-shell-padding";
import { cn, formatDuration } from "@/lib/utils";
import { usePlaybackQueue } from "../hooks/use-playback-queue";
import { usePlayerStore } from "../stores/player-store";

export function QueuePanel() {
  const open = usePlayerStore((s) => s.panel === "queue");
  return open ? <QueueList /> : null;
}

function QueueList() {
  const { queue, index, playing, close, select } = usePlaybackQueue();
  const removeShellPadding = useShellPadding((state) => state.removePadding);
  const active = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [index, queue]);
  return (
    <aside
      aria-label="播放列表"
      className={cn(
        "flex w-full shrink-0 flex-col overflow-hidden bg-bg-panel",
        removeShellPadding
          ? "rounded-none shadow-none"
          : "rounded-[var(--radius-surface)] shadow-[var(--shadow-heavy)]",
      )}
    >
      <div className="flex items-center gap-2 px-4 py-2.5">
        <h2 className="font-[family-name:var(--font-title)] text-base font-bold">播放列表</h2>
        <span className="flex-1 text-xs text-text-muted">{queue.length} 首</span>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="icon" aria-label="关闭播放列表" className="h-7 w-7" onClick={close}>
                <X className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>关闭播放列表</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      {!queue.length ? (
        <p className="m-auto text-sm text-text-muted">播放列表为空</p>
      ) : (
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {queue.map((track, i) => {
            const current = i === index;
            const Indicator = playing ? AudioLines : Pause;
            return (
              <li key={track.id + ":" + i} ref={current ? active : undefined}>
                <Button
                  variant="icon"
                  className={cn(
                    "h-auto w-full justify-start gap-3 px-3 py-2 text-left",
                    current &&
                      "bg-bg-interactive text-brand hover:bg-bg-interactive hover:text-brand",
                  )}
                  aria-current={current ? "true" : undefined}
                  onClick={() => select(i)}
                >
                  <span className="flex w-5 shrink-0 justify-center text-xs tabular-nums">
                    {current ? <Indicator className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-sm font-bold",
                        !current && "text-text-base",
                      )}
                    >
                      {track.title}
                    </span>
                    <span className="block truncate text-xs text-text-muted">
                      {track.artists.join(" / ")}
                    </span>
                  </span>
                  <span className="text-xs tabular-nums">{formatDuration(track.durationSec)}</span>
                </Button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
