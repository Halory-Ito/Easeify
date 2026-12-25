import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFileSize, formatQualitySummary } from "@/features/local-music/utils/audio-quality";
import type { AudioQuality, AudioQualityTier } from "@/lib/db/db";
import { cn } from "@/lib/utils";

export interface QualityBadgeProps {
  quality?: AudioQuality;
  className?: string;
}

const TIER_STYLES: Record<AudioQualityTier, string> = {
  "hi-res": "border-warning/70 text-warning",
  lossless: "border-positive/70 text-positive",
  hq: "border-border-light text-text-secondary",
  standard: "border-border-dark text-text-muted",
};

export function QualityBadge({ quality, className }: QualityBadgeProps) {
  if (!quality) return null;

  const summary = formatQualitySummary(quality);
  const size = formatFileSize(quality.fileSize);
  const tooltip = size ? `${summary} · ${size}` : summary;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-[var(--radius-control)] border px-2 py-[1px] text-[0.65625rem] leading-[1.33] font-semibold tracking-wide",
              TIER_STYLES[quality.tier],
              className,
            )}
          >
            {quality.badge}
          </span>
        </TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
