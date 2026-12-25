import { Disc3 } from "lucide-react";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import { cn } from "@/lib/utils";

export interface TrackCoverProps {
  trackId?: string;
  remoteCoverUrl?: string;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export function TrackCover({
  trackId,
  remoteCoverUrl,
  alt,
  className,
  iconClassName,
}: TrackCoverProps) {
  const coverUrl = useTrackCoverUrl(trackId, remoteCoverUrl);

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-bg-card-mid",
        className,
      )}
    >
      {coverUrl ? (
        <img src={coverUrl} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <Disc3 className={cn("h-5 w-5 text-text-muted", iconClassName)} />
      )}
    </div>
  );
}
