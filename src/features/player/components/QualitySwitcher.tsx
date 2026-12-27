import { Check, ChevronUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFileSize, formatQualitySummary } from "@/features/local-music/utils/audio-quality";
import { useQualitySwitcher } from "@/features/player/hooks/use-quality-switcher";
import type { AudioQualityTier } from "@/lib/db/db";
import { cn } from "@/lib/utils";

const TIER_PILL_STYLES: Record<AudioQualityTier, string> = {
  "hi-res": "bg-warning/15 text-warning hover:bg-warning/25",
  lossless: "bg-positive/15 text-positive hover:bg-positive/25",
  hq: "bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base",
  standard: "bg-bg-interactive text-text-muted hover:bg-bg-card-elevated hover:text-text-base",
};

const TIER_TAG_STYLES: Record<AudioQualityTier, string> = {
  "hi-res": "bg-warning/15 text-warning",
  lossless: "bg-positive/15 text-positive",
  hq: "bg-bg-interactive text-text-secondary",
  standard: "bg-bg-interactive text-text-muted",
};

export function QualitySwitcher() {
  const [open, setOpen] = useState(false);
  const {
    currentTrack,
    badge,
    resolvedQuality,
    localVariants,
    onlineMatchId,
    onlineOptions,
    onlineQualitiesLoading,
    effectiveOnlineLevel,
    canSwitch,
    selectLocalVariant,
    selectOnlineLevel,
  } = useQualitySwitcher(open);

  if (!currentTrack || !badge) return null;

  if (!canSwitch) {
    const summary = formatQualitySummary(resolvedQuality ?? undefined);
    const size = formatFileSize(resolvedQuality?.fileSize);
    const detail = [summary, size].filter(Boolean).join(" · ");

    const pill = (
      <span
        className={cn(
          "inline-flex h-7 items-center rounded-[var(--radius-control)] px-2.5 text-[0.6875rem] font-semibold tracking-wide select-none",
          TIER_TAG_STYLES[badge.tier],
        )}
      >
        {badge.label}
      </span>
    );

    if (!detail) return pill;
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>{pill}</TooltipTrigger>
          <TooltipContent>{detail}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="icon"
          aria-label={`音质：${badge.label}，点击切换音质`}
          aria-expanded={open}
          className={cn(
            "h-7 w-auto gap-1 px-2.5 text-[0.6875rem] font-semibold tracking-wide",
            TIER_PILL_STYLES[badge.tier],
          )}
        >
          <span>{badge.label}</span>
          <ChevronUp
            aria-hidden="true"
            className={cn("h-3 w-3 transition-transform", open && "rotate-180")}
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="end"
        sideOffset={10}
        className="max-h-[min(70vh,var(--radix-popover-content-available-height))] w-[216px] overflow-y-auto p-1.5"
      >
        <div className="space-y-1">
          {localVariants.length > 0 ? (
            <div className="space-y-0.5">
              {localVariants.map((variant) => {
                const isActive = currentTrack.id === variant.id;
                const q = variant.audioQuality;
                const summary = formatQualitySummary(q);
                const tier: AudioQualityTier = q?.tier ?? "standard";

                return (
                  <Button
                    key={variant.id}
                    onClick={() => {
                      selectLocalVariant(variant);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex h-auto w-full items-center justify-between gap-2 bg-transparent px-2.5 py-2 text-left font-normal text-text-base hover:bg-bg-interactive",
                      isActive && "bg-bg-selected",
                    )}
                  >
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-[var(--radius-control)] px-1.5 py-[1px] text-[0.625rem] font-semibold",
                            TIER_TAG_STYLES[tier],
                          )}
                        >
                          {q?.badge ?? "本地"}
                        </span>
                        <span className="truncate text-[0.8125rem] font-medium text-text-base">
                          本地 · {q?.format ?? "音频"}
                        </span>
                      </span>
                      {summary ? (
                        <span className="block truncate text-[0.6875rem] text-text-muted">
                          {summary}
                        </span>
                      ) : null}
                    </span>
                    {isActive ? <Check className="h-4 w-4 shrink-0 text-brand" /> : null}
                  </Button>
                );
              })}
            </div>
          ) : null}

          {localVariants.length > 0 && onlineMatchId ? (
            <div className="my-1 h-px bg-border-dark/40" />
          ) : null}

          {onlineMatchId ? (
            onlineQualitiesLoading ? (
              <div className="space-y-1 p-1">
                <div className="h-8 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
                <div className="h-8 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
                <div className="h-8 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
                <div className="h-8 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
              </div>
            ) : (
              <div className="space-y-0.5">
                {onlineOptions.map((option) => {
                  const isActive =
                    currentTrack.source === "netease" && effectiveOnlineLevel === option.level;

                  return (
                    <Button
                      key={option.level}
                      disabled={!option.playable}
                      onClick={() => {
                        if (!option.playable) return;
                        selectOnlineLevel(option.level);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex h-auto w-full items-center justify-between gap-2 bg-transparent px-2.5 py-2 text-left font-normal text-text-base hover:bg-bg-interactive disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale disabled:hover:bg-transparent",
                        isActive && "bg-bg-selected",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            "rounded-[var(--radius-control)] px-1.5 py-[1px] text-[0.625rem] font-semibold",
                            TIER_TAG_STYLES[option.tier],
                          )}
                        >
                          {option.badge}
                        </span>
                        <span className="text-[0.8125rem] font-medium text-text-base">
                          {option.label}
                        </span>
                      </span>
                      {isActive ? <Check className="h-4 w-4 shrink-0 text-brand" /> : null}
                    </Button>
                  );
                })}
              </div>
            )
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
