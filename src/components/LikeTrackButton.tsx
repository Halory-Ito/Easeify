import { Heart } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface LikeTrackButtonProps {
  liked: boolean;
  trackTitle?: string;
  onToggle: () => void;
  className?: string;
  iconClassName?: string;
}

export function LikeTrackButton({
  liked,
  trackTitle,
  onToggle,
  className,
  iconClassName,
}: LikeTrackButtonProps) {
  const label = liked
    ? trackTitle
      ? `取消喜欢 ${trackTitle}`
      : "取消喜欢"
    : trackTitle
      ? `喜欢 ${trackTitle}`
      : "喜欢";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="icon"
          aria-label={label}
          aria-pressed={liked}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          className={cn(
            "h-8 w-8 transition-transform active:scale-90",
            liked ? "text-brand hover:text-brand" : "text-text-muted hover:text-text-base",
            className,
          )}
        >
          <Heart
            className={cn("h-4 w-4 transition-colors", liked && "fill-brand", iconClassName)}
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{liked ? "取消喜欢" : "喜欢"}</TooltipContent>
    </Tooltip>
  );
}
