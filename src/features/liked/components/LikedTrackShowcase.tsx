import { Download, ListPlus, Pause, Play } from "lucide-react";
import type { MouseEvent } from "react";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { TrackSourceIcon } from "@/components/TrackSourceIcon";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlbumLink, ArtistLinks } from "@/features/catalog/components/CatalogLinks";
import { trackDragProps } from "@/features/library/utils/track-drag";
import type { LikedViewMode } from "@/features/liked/components/LikedHeroBanner";
import { QualityBadge } from "@/features/local-music/components/QualityBadge";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import {
  getDownloadableNeteaseId,
  openDownloadDialog,
} from "@/features/netease/hooks/use-download-dialog";
import type { Track } from "@/lib/db/db";
import { cn, formatDuration } from "@/lib/utils";

export interface LikedTrackShowcaseProps {
  tracks: Track[];
  viewMode: LikedViewMode;
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (index: number) => void;
  onToggleLike: (track: Track) => void;
  onPickPlaylist: (track: Track) => void;
  onContextMenu: (event: MouseEvent, track: Track, index: number) => void;
}

export function LikedTrackShowcase({
  tracks,
  viewMode,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onToggleLike,
  onPickPlaylist,
  onContextMenu,
}: LikedTrackShowcaseProps) {
  if (viewMode === "wall") {
    return (
      <TooltipProvider>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {tracks.map((track, index) => {
            const isActive = track.id === currentTrackId;
            return (
              <article
                key={track.id}
                {...trackDragProps(track)}
                onContextMenu={(event) => onContextMenu(event, track, index)}
                className={cn(
                  "group flex flex-col gap-2.5 rounded-[var(--radius-surface)] bg-bg-interactive/45 p-3 transition-colors hover:bg-bg-interactive/80",
                  isActive && "bg-bg-interactive/85 ring-1 ring-brand/40",
                )}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid">
                  <TrackCover
                    trackId={track.source === "local" || track.hasCover ? track.id : undefined}
                    remoteCoverUrl={track.coverUrl}
                    alt={track.title}
                    className="h-full w-full rounded-none transition-transform duration-300 group-hover:scale-105"
                    iconClassName="h-10 w-10"
                  />
                  <div
                    className={cn(
                      "absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity",
                      isActive && isPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <Button
                      variant="icon"
                      aria-label={
                        isActive && isPlaying ? `暂停 ${track.title}` : `播放 ${track.title}`
                      }
                      onClick={() => onPlayTrack(index)}
                      className="h-11 w-11 rounded-full bg-brand text-on-brand shadow-[var(--shadow-heavy)] hover:bg-brand hover:text-on-brand"
                    >
                      {isActive && isPlaying ? (
                        <Pause className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      )}
                    </Button>
                  </div>
                  <div className="absolute top-2 right-2">
                    <LikeTrackButton
                      liked
                      trackTitle={track.title}
                      onToggle={() => onToggleLike(track)}
                      className="h-7 w-7 bg-bg-surface/80 backdrop-blur-sm hover:bg-bg-surface"
                    />
                  </div>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1">
                    <Button
                      onClick={() => onPlayTrack(index)}
                      className={cn(
                        "h-auto min-w-0 justify-start truncate bg-transparent p-0 text-left text-[0.875rem] font-bold hover:bg-transparent",
                        isActive ? "text-brand" : "text-text-bright",
                      )}
                    >
                      <span className="truncate">{track.title}</span>
                    </Button>
                    <TrackSourceIcon local={track.source === "local"} />
                  </div>
                  <ArtistLinks
                    artists={track.artists}
                    className="block truncate text-[0.75rem] text-text-muted"
                  />
                </div>
              </article>
            );
          })}
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
          {tracks.map((track, index) => {
            const isActive = track.id === currentTrackId;
            return (
              <article
                key={track.id}
                {...trackDragProps(track)}
                onContextMenu={(event) => onContextMenu(event, track, index)}
                className={cn(
                  "group flex min-w-0 items-center gap-3.5 rounded-[var(--radius-surface)] bg-bg-interactive/45 p-3 transition-colors hover:bg-bg-interactive/80",
                  isActive && "bg-bg-interactive/85 ring-1 ring-brand/40",
                )}
              >
                {/* Cover Art with Play Overlay */}
                <div className="relative size-16 shrink-0 overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
                  <TrackCover
                    trackId={track.source === "local" || track.hasCover ? track.id : undefined}
                    remoteCoverUrl={track.coverUrl}
                    alt={track.title}
                    className="h-full w-full rounded-none"
                    iconClassName="h-6 w-6"
                  />
                  <Button
                    variant="icon"
                    aria-label={
                      isActive && isPlaying ? `暂停 ${track.title}` : `播放 ${track.title}`
                    }
                    onClick={() => onPlayTrack(index)}
                    className={cn(
                      "absolute inset-0 h-full w-full rounded-none bg-black/50 text-text-bright transition-opacity hover:bg-black/55 hover:text-text-bright",
                      isActive && isPlaying
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                    )}
                  >
                    {isActive && isPlaying ? (
                      <Pause className="h-5 w-5 fill-brand text-brand" />
                    ) : (
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    )}
                  </Button>
                </div>

                {/* Track Info */}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <Button
                      onClick={() => onPlayTrack(index)}
                      className={cn(
                        "h-auto min-w-0 justify-start truncate bg-transparent p-0 text-left text-[0.9375rem] font-bold hover:bg-transparent",
                        isActive ? "text-brand" : "text-text-bright",
                      )}
                    >
                      <span className="truncate">{track.title}</span>
                    </Button>
                    {track.audioQuality ? <QualityBadge quality={track.audioQuality} /> : null}
                    <TrackSourceIcon local={track.source === "local"} />
                  </div>

                  <ArtistLinks
                    artists={track.artists}
                    className="block truncate text-[0.8125rem] text-text-secondary"
                  />

                  <div className="flex items-center gap-1.5 text-[0.75rem] text-text-muted">
                    {track.album ? (
                      <AlbumLink
                        album={track.album}
                        artist={track.artists[0]}
                        className="min-w-0 truncate text-[0.75rem] text-text-muted"
                      />
                    ) : null}
                    {track.album && track.durationSec > 0 ? <span>·</span> : null}
                    {track.durationSec > 0 ? (
                      <span className="shrink-0 tabular-nums">
                        {formatDuration(track.durationSec)}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex shrink-0 items-center gap-0.5">
                  <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    {getDownloadableNeteaseId(track) ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="icon"
                            aria-label={`下载 ${track.title}`}
                            onClick={() => openDownloadDialog(track)}
                            className="h-8 w-8"
                          >
                            <Download className="h-4 w-4" />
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
                          onClick={() => onPickPlaylist(track)}
                          className="h-8 w-8"
                        >
                          <ListPlus className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>添加到歌单</TooltipContent>
                    </Tooltip>
                  </div>

                  <LikeTrackButton
                    liked
                    trackTitle={track.title}
                    onToggle={() => onToggleLike(track)}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </TooltipProvider>
  );
}
