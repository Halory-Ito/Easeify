import { ListMusic } from "lucide-react";
import { usePlaylistCoverUrl } from "@/features/library/hooks/use-local-library";
import { cn } from "@/lib/utils";

export interface PlaylistCoverProps {
  playlistId: string;
  hasCustomCover?: boolean;
  remoteCoverUrl?: string;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export function PlaylistCover({
  playlistId,
  hasCustomCover,
  remoteCoverUrl,
  alt,
  className,
  iconClassName,
}: PlaylistCoverProps) {
  const coverUrl = usePlaylistCoverUrl(playlistId, hasCustomCover, remoteCoverUrl);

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
        <ListMusic className={cn("h-10 w-10 text-text-muted", iconClassName)} />
      )}
    </div>
  );
}
