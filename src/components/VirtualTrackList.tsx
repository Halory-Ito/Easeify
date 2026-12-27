import { LikeTrackButton } from "@/components/LikeTrackButton";
import { QualityBadge } from "@/features/local-music/components/QualityBadge";
import { TrackSourceIcon } from "@/components/TrackSourceIcon";
import { useLibraryActions, useLikedTrackIds } from "@/features/library/hooks/use-local-library";
import { trackDragProps } from "@/features/library/utils/track-drag";
import { Link } from "@tanstack/react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Download, ListPlus, Loader2, Pause, Play } from "lucide-react";
import { Fragment, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PickPlaylistDialog } from "@/features/library/components/PickPlaylistDialog";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import {
  getDownloadableNeteaseId,
  openDownloadDialog,
} from "@/features/netease/hooks/use-download-dialog";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import type { Track } from "@/lib/db/db";
import { cn, formatDuration } from "@/lib/utils";

import type { TrackContextMenuProps } from "@/features/local-music/components/TrackContextMenu";
interface VirtualTrackListProps {
  items: { track: Track; isLocalMatch: boolean }[];
  queueKey: string;
  scope?: "online" | "local";
  scrollRef: RefObject<HTMLElement | null>;
  extraItems?: TrackContextMenuProps["extraItems"];
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}
export function VirtualTrackList({
  items,
  queueKey,
  scope,
  scrollRef,
  extraItems,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: VirtualTrackListProps) {
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const likedIds = useLikedTrackIds();
  const { toggleLikeTrack } = useLibraryActions();
  const [pickingTrack, setPickingTrack] = useState<Track | null>(null);

  const listRef = useRef<HTMLOListElement>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  const tracks = useMemo(() => items.map((item) => item.track), [items]);

  const handlePlay = (index: number) => {
    const target = tracks[index];
    if (!target) return;
    if (currentTrack?.id === target.id && usePlayerStore.getState().playlistId === queueKey) {
      if (isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
      togglePlay();
      return;
    }
    setQueue(tracks, index, queueKey);
  };

  const trackMenu = useTrackContextMenu(tracks, handlePlay, queueKey);

  const totalCount = hasMore ? items.length + 1 : items.length;
  const virtualizer = useVirtualizer({
    count: totalCount,
    getScrollElement: () => scrollRef.current ?? listRef.current?.parentElement ?? null,
    estimateSize: () => 60,
    overscan: 6,
    scrollMargin: scope ? (listRef.current?.offsetTop ?? 0) : 0,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const lastVirtualIndex = virtualItems[virtualItems.length - 1]?.index ?? -1;

  useEffect(() => {
    if (
      lastVirtualIndex >= items.length - 1 &&
      items.length > 0 &&
      hasMore &&
      !loadingMore &&
      onLoadMoreRef.current
    ) {
      onLoadMoreRef.current();
    }
  }, [lastVirtualIndex, items.length, hasMore, loadingMore]);

  return (
    <>
      <TooltipProvider>
        <ol
          ref={listRef}
          className="@container relative w-full"
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          {virtualItems.map((virtualRow) => {
            const isLoaderRow = virtualRow.index >= items.length;
            const entry = items[virtualRow.index];
            const translateY = virtualRow.start - virtualizer.options.scrollMargin;

            if (isLoaderRow || !entry) {
              return (
                <li
                  key="loader"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${translateY}px)`,
                  }}
                  className="flex items-center justify-center text-[0.75rem] text-text-muted"
                >
                  {loadingMore ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      正在加载更多...
                    </span>
                  ) : null}
                </li>
              );
            }

            const { track, isLocalMatch } = entry;
            const mode = scope ?? (track.source === "local" ? "local" : "online");
            const index = virtualRow.index;
            const isActive = currentTrack?.id === track.id;

            return (
              <li
                key={`${track.id}-${index}`}
                data-index={index}
                ref={virtualizer.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${translateY}px)`,
                }}
                className="pb-1"
              >
                <div
                  {...trackDragProps(track)}
                  onContextMenu={(event) => trackMenu.openContextMenu(event, track, index)}
                  className={cn(
                    "group flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 transition-colors hover:bg-bg-interactive",
                    isActive && "bg-bg-interactive/80",
                  )}
                >
                  <Button
                    variant="icon"
                    aria-label={
                      isActive && isPlaying ? `暂停 ${track.title}` : `播放 ${track.title}`
                    }
                    onClick={() => handlePlay(index)}
                    className="h-7 w-7 shrink-0 hover:bg-transparent"
                  >
                    {isActive && isPlaying ? (
                      <Pause className="size-4 fill-brand text-brand" />
                    ) : (
                      <>
                        <span
                          className={cn(
                            "text-xs tabular-nums group-hover:hidden",
                            isActive ? "font-bold text-brand" : "text-text-muted",
                          )}
                        >
                          {index + 1}
                        </span>
                        <Play className="hidden size-4 fill-current text-text-base group-hover:block" />
                      </>
                    )}
                  </Button>

                  <Button
                    variant="icon"
                    aria-label={`播放 ${track.title}`}
                    onClick={() => handlePlay(index)}
                    className="h-10 w-10 shrink-0 rounded-[var(--radius-media)] p-0 hover:bg-transparent"
                  >
                    <TrackCover
                      trackId={track.source === "local" || track.hasCover ? track.id : undefined}
                      remoteCoverUrl={track.coverUrl}
                      alt=""
                      className="size-10 rounded-[var(--radius-media)]"
                    />
                  </Button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Button
                        onClick={() => handlePlay(index)}
                        className={cn(
                          "h-auto min-w-0 justify-start truncate bg-transparent p-0 text-left text-sm font-medium hover:bg-transparent",
                          isActive ? "font-bold text-brand" : "text-text-base",
                        )}
                      >
                        <span className="truncate">{track.title}</span>
                      </Button>
                      {track.source === "netease" && <QualityBadge quality={track.audioQuality} />}
                      {mode === "online" && <TrackSourceIcon local={isLocalMatch} />}
                    </div>

                    <div className="flex min-w-0 items-center gap-1 text-xs text-text-muted">
                      <span className="min-w-0 truncate">
                        {track.artists.map((artist, artistIdx) => (
                          <Fragment key={`${artist}-${artistIdx}`}>
                            {artistIdx > 0 ? <span className="mx-1">/</span> : null}
                            <Link
                              to="/search"
                              search={{
                                q: artist,
                                ...(mode === "local" ? { scope: "local" as const } : {}),
                                type: "artists",
                              }}
                              className="transition-colors hover:text-text-base"
                            >
                              {artist}
                            </Link>
                          </Fragment>
                        ))}
                        {track.album ? (
                          <>
                            {track.artists.length > 0 ? <span className="mx-1">·</span> : null}
                            <Link
                              to="/search"
                              search={{
                                q: track.album,
                                ...(mode === "local" ? { scope: "local" as const } : {}),
                                type: "albums",
                              }}
                              className="transition-colors hover:text-text-base"
                            >
                              {track.album}
                            </Link>
                          </>
                        ) : null}
                      </span>
                    </div>
                  </div>

                  <span className="hidden shrink-0 text-xs tabular-nums text-text-muted @md:block">
                    {formatDuration(track.durationSec)}
                  </span>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <LikeTrackButton
                      liked={likedIds.has(track.id)}
                      trackTitle={track.title}
                      onToggle={() => void toggleLikeTrack(track)}
                      className={cn(
                        !likedIds.has(track.id) &&
                          "opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100",
                      )}
                    />

                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {getDownloadableNeteaseId(track) ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="icon"
                              aria-label={`下载 ${track.title}`}
                              onClick={() => openDownloadDialog(track, queueKey)}
                              className="h-8 w-8"
                            >
                              <Download className="size-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>下载歌曲</TooltipContent>
                        </Tooltip>
                      ) : null}

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="icon"
                            aria-label={`添加 ${track.title} 到歌单`}
                            onClick={() => setPickingTrack(track)}
                            className="h-8 w-8"
                          >
                            <ListPlus className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>添加到歌单</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </TooltipProvider>

      <TrackContextMenu
        target={trackMenu.target}
        extraItems={extraItems}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        onClose={trackMenu.closeContextMenu}
        {...trackMenu.actions}
      />

      <PickPlaylistDialog track={pickingTrack} onClose={() => setPickingTrack(null)} />
    </>
  );
}
