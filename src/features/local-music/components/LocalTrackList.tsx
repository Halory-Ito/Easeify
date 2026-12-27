import { Link } from "@tanstack/react-router";
import { Clock, FolderCog, Pause, Play } from "lucide-react";
import type { MouseEvent, Ref } from "react";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { Button } from "@/components/ui/Button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AlbumLink, ArtistLinks } from "@/features/catalog/components/CatalogLinks";
import { useLibraryActions, useLikedTrackIds } from "@/features/library/hooks/use-local-library";
import { trackDragProps } from "@/features/library/utils/track-drag";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import type { Track } from "@/lib/db/db";
import { cn, formatDuration } from "@/lib/utils";

export interface LocalTrackListProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  hideAlbumColumn?: boolean;
  /** Constrains the table to its parent's remaining height and scrolls only the rows. */
  rowsRef?: Ref<HTMLDivElement>;
  fillHeight?: boolean;
  onPlayTrack: (index: number) => void;
  onRowContextMenu?: (event: MouseEvent, track: Track, index: number) => void;
}

export function LocalTrackList({
  tracks,
  currentTrackId,
  isPlaying,
  hideAlbumColumn = false,
  rowsRef,
  fillHeight = false,
  onPlayTrack,
  onRowContextMenu,
}: LocalTrackListProps) {
  const likedIds = useLikedTrackIds();
  const { toggleLikeTrack } = useLibraryActions();

  if (tracks.length === 0) {
    return (
      <div className="empty-state flex-1 overflow-y-auto">
        <p className="text-[1rem] font-bold text-text-base">尚未导入本地音乐</p>
        <p className="mt-1 text-[0.875rem] text-text-muted">
          前往设置页添加本地音乐文件夹，即可自动解析封面、歌词、艺术家与音质信息。
        </p>
        <Link to="/settings" className="mt-4">
          <Button variant="brandPill">
            <FolderCog className="h-4 w-4" />
            前往设置添加文件夹
          </Button>
        </Link>
      </div>
    );
  }

  const gridClass = hideAlbumColumn
    ? "grid-cols-[36px_minmax(0,1fr)_32px_56px]"
    : "grid-cols-[36px_minmax(0,1fr)_32px_56px] @[460px]:grid-cols-[36px_minmax(0,2fr)_minmax(0,1.2fr)_32px_56px]";

  return (
    <TooltipProvider>
      <div
        className={cn(
          "@container min-w-0",
          fillHeight ? "flex min-h-0 flex-1 flex-col" : "overflow-x-auto",
        )}
      >
        {/* Header Row */}
        <div
          className={cn(
            "grid shrink-0 items-center gap-3 px-4 pb-2 text-[0.75rem] font-semibold uppercase tracking-[1.2px] text-text-muted",
            fillHeight && "overflow-y-hidden pr-5 [scrollbar-gutter:stable]",
            gridClass,
          )}
        >
          <span className="text-center">#</span>
          <span>标题 / 艺术家</span>
          {hideAlbumColumn ? null : <span className="hidden @[460px]:block">专辑</span>}
          <span />
          <span className="flex items-center justify-end pr-1">
            <Clock className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Rows */}
        <div
          ref={rowsRef}
          className={cn(
            "mt-1 space-y-0.5",
            fillHeight && "min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-gutter:stable]",
          )}
        >
          {tracks.map((track, index) => {
            const isActive = track.id === currentTrackId;

            return (
              <div
                key={track.id}
                {...trackDragProps(track)}
                onContextMenu={
                  onRowContextMenu ? (event) => onRowContextMenu(event, track, index) : undefined
                }
                className={cn(
                  "group grid items-center gap-3 rounded-[var(--radius-control)] px-4 py-2 transition-colors hover:bg-bg-interactive",
                  gridClass,
                  isActive && "bg-bg-interactive/80",
                )}
              >
                {/* Index / Play button */}
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    aria-label={
                      isActive && isPlaying ? `暂停 ${track.title}` : `播放 ${track.title}`
                    }
                    onClick={() => onPlayTrack(index)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors hover:text-text-base"
                  >
                    {isActive && isPlaying ? (
                      <Pause className="h-4 w-4 fill-brand text-brand" />
                    ) : (
                      <>
                        <span
                          className={cn(
                            "text-[0.8125rem] tabular-nums group-hover:hidden",
                            isActive ? "font-bold text-brand" : "text-text-muted",
                          )}
                        >
                          {index + 1}
                        </span>
                        <Play className="hidden h-4 w-4 fill-current text-text-base group-hover:block" />
                      </>
                    )}
                  </button>
                </div>

                {/* Cover + Title + Artists + Quality Badge + Lyric tag */}
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    aria-label={`播放 ${track.title}`}
                    onClick={() => onPlayTrack(index)}
                    className="shrink-0 cursor-pointer"
                  >
                    <TrackCover
                      trackId={track.id}
                      remoteCoverUrl={track.coverUrl}
                      alt={track.title}
                      className="h-10 w-10 rounded-[var(--radius-media)]"
                      iconClassName="h-4 w-4"
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(index)}
                        className={cn(
                          "cursor-pointer truncate text-left text-[0.875rem] font-bold transition-colors",
                          isActive ? "text-brand" : "text-text-base",
                        )}
                      >
                        {track.title}
                      </button>
                    </div>
                    <ArtistLinks
                      artists={track.artists}
                      className="block text-[0.75rem] text-text-muted"
                    />
                  </div>
                </div>

                {/* Album */}
                {hideAlbumColumn ? null : (
                  <div className="hidden min-w-0 @[460px]:block">
                    <AlbumLink
                      album={track.album}
                      artist={track.artists[0]}
                      className="block text-[0.8125rem] text-text-muted"
                    />
                  </div>
                )}

                {/* Like */}
                <div className="flex items-center justify-center">
                  <LikeTrackButton
                    liked={likedIds.has(track.id)}
                    trackTitle={track.title}
                    onToggle={() => void toggleLikeTrack(track)}
                    className={cn(
                      !likedIds.has(track.id) &&
                        "opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100",
                    )}
                  />
                </div>

                {/* Duration */}
                <span className="pr-1 text-right text-[0.75rem] tabular-nums text-text-muted">
                  {formatDuration(track.durationSec)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </TooltipProvider>
  );
}
