import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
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

export function PlaylistCoverPreview({
  playlistId,
  hasCustomCover,
  remoteCoverUrl,
  alt,
}: PlaylistCoverProps) {
  const url = usePlaylistCoverUrl(playlistId, hasCustomCover, remoteCoverUrl);
  const frame =
    "relative flex size-40 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-elevated shadow-[var(--shadow-heavy)]";
  if (!url)
    return (
      <div className={frame}>
        <ListMusic className="size-14 text-text-muted" />
      </div>
    );
  return (
    <Dialog>
      <DialogTrigger
        aria-label="查看封面"
        className={cn(
          frame,
          "group cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-base",
        )}
      >
        <img src={url} alt={alt} className="size-full object-cover" />
        <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-[var(--radius-control)] bg-bg-surface/90 px-3 py-1 text-[0.75rem] font-medium text-text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          查看封面
        </span>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="w-fit max-w-[90vw] overflow-hidden rounded-[var(--radius-overlay)] p-0 [&>button]:bg-bg-surface/90 [&>button]:text-text-base"
      >
        <DialogTitle className="sr-only">{alt} 的歌单封面</DialogTitle>
        <img src={url} alt={alt} className="max-h-[85vh] w-[min(85vh,90vw)] object-contain" />
      </DialogContent>
    </Dialog>
  );
}
