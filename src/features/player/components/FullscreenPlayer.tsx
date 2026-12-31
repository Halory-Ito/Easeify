import Atropos from "atropos/react";
import { ChevronDown, Disc3, Eye, EyeOff, Timer } from "lucide-react";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { Button } from "@/components/ui/Button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsTrackLiked, useLibraryActions } from "@/features/library/hooks/use-local-library";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import { useShellPadding } from "@/features/settings/hooks/use-shell-padding";
import { cn } from "@/lib/utils";
import { useFullscreenPlayer } from "../hooks/use-fullscreen-player";
import { nextControlsMode, selectCurrentTrack, usePlayerStore } from "../stores/player-store";

const modes = {
  always: { icon: Eye, label: "常显" },
  hidden: { icon: EyeOff, label: "隐藏" },
  auto: { icon: Timer, label: "自动隐藏" },
};

export function FullscreenPlayer({ controlsHidden }: { controlsHidden: boolean }) {
  const track = usePlayerStore(selectCurrentTrack);
  const liked = useIsTrackLiked(track?.id);
  const { toggleLikeTrack } = useLibraryActions();
  const cover = useTrackCoverUrl(track?.id, track?.coverUrl);
  const toggle = useFullscreenPlayer((s) => s.toggle);
  const mode = usePlayerStore((s) => s.controlsMode);
  const cycleMode = usePlayerStore((s) => s.cycleControlsMode);
  const removeShellPadding = useShellPadding((state) => state.removePadding);
  const hideActions = mode === "auto" && controlsHidden;
  const ModeIcon = modes[mode].icon;
  const label = `播放栏：${modes[mode].label}，点击切换为${modes[nextControlsMode[mode]].label}`;
  if (!track) return null;
  return (
    <section
      aria-label="全屏播放"
      className={cn(
        "relative isolate flex min-w-0 flex-1 flex-col items-center justify-center gap-5 overflow-hidden bg-bg-panel p-6",
        removeShellPadding ? "rounded-none" : "rounded-[var(--radius-surface)]",
      )}
    >
      {cover && (
        <img
          src={cover}
          alt=""
          className="absolute inset-0 -z-10 size-full scale-110 object-cover opacity-30 blur-3xl"
        />
      )}
      <div
        inert={hideActions}
        className="absolute top-4 left-4 z-10 flex items-center gap-1 transition-opacity duration-200 inert:opacity-0 motion-reduce:transition-none"
      >
        <Button
          variant="icon"
          aria-label="退出全屏播放"
          onClick={toggle}
          className="text-text-base"
        >
          <ChevronDown className="size-5" />
        </Button>
        <Button
          variant="icon"
          aria-label={label}
          title={label}
          onClick={cycleMode}
          className="text-text-base"
        >
          <ModeIcon className="size-5" />
        </Button>
        <TooltipProvider>
          <LikeTrackButton
            liked={liked}
            trackTitle={track.title}
            onToggle={() => void toggleLikeTrack(track)}
            className="h-9 w-9 text-text-base"
            iconClassName="size-5"
          />
        </TooltipProvider>
      </div>
      <Atropos
        className="aspect-square w-[min(55vh,80%,560px)] min-h-0 motion-reduce:pointer-events-none"
        innerClassName="rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-heavy)]"
        rotateXMax={7}
        rotateYMax={7}
        activeOffset={24}
        shadow={false}
      >
        {cover ? (
          <img
            data-atropos-offset="2"
            draggable={false}
            src={cover}
            alt={track.title}
            className="absolute -top-[3%] -left-[3%] size-[106%] max-w-none object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center">
            <Disc3 data-atropos-offset="4" className="size-1/3 text-text-muted" />
          </span>
        )}
      </Atropos>
      <div className="w-full space-y-1 text-center">
        <h1 className="truncate font-[family-name:var(--font-title)] text-2xl font-bold text-text-bright">
          {track.title}
        </h1>
        <p className="truncate text-base text-text-secondary">{track.artists.join(" / ")}</p>
        <p className="truncate text-sm text-text-muted">{track.album}</p>
      </div>
    </section>
  );
}
