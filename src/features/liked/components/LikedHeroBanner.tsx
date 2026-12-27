import { Download, Heart, ImagePlus, LayoutGrid, Play, Rows3, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { LikedSummary } from "@/features/liked/utils/liked-tracks";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import type { Track } from "@/lib/db/db";
import { cn } from "@/lib/utils";

export type LikedViewMode = "cards" | "wall";
export type LikedTab = "tracks" | "artists" | "albums";

export interface LikedHeroBannerProps {
  tracks: Track[];
  summary: LikedSummary;
  likedArtistCount: number;
  likedAlbumCount: number;
  downloadableCount: number;
  customCoverUrl: string | null;
  hasCustomCover: boolean;
  activeTab: LikedTab;
  viewMode: LikedViewMode;
  onChangeViewMode: (mode: LikedViewMode) => void;
  onPlayAll: () => void;
  onShufflePlay: () => void;
  onOpenBatchDownload: () => void;
  onOpenCoverDialog: () => void;
}

function formatCollectionDuration(totalSec: number): string {
  const totalMinutes = Math.round(totalSec / 60);
  if (totalMinutes < 60) return `${totalMinutes} 分钟`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours} 小时 ${minutes} 分` : `${hours} 小时`;
}

export function LikedHeroBanner({
  tracks,
  summary,
  likedArtistCount,
  likedAlbumCount,
  downloadableCount,
  customCoverUrl,
  hasCustomCover,
  activeTab,
  viewMode,
  onChangeViewMode,
  onPlayAll,
  onShufflePlay,
  onOpenBatchDownload,
  onOpenCoverDialog,
}: LikedHeroBannerProps) {
  const leadTrack = tracks[0];
  const leadCoverUrl = useTrackCoverUrl(
    !hasCustomCover && leadTrack && (leadTrack.source === "local" || leadTrack.hasCover)
      ? leadTrack.id
      : undefined,
    !hasCustomCover ? leadTrack?.coverUrl : undefined,
  );
  const ambientUrl = customCoverUrl ?? leadCoverUrl;
  const mosaicTracks = tracks.slice(0, 4);
  const previewableCoverUrl = customCoverUrl ?? (mosaicTracks.length < 4 ? leadCoverUrl : null);

  return (
    <section
      aria-label="我喜欢的音乐概览"
      className="group/hero relative isolate overflow-hidden rounded-[var(--radius-surface)] bg-bg-interactive/45 p-5 shadow-[var(--shadow-medium)] sm:p-6"
    >
      {/* Subtle Ambient Backdrop from Custom or Latest Liked Cover */}
      {ambientUrl ? (
        <img
          src={ambientUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full scale-110 object-cover opacity-20 blur-3xl"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-brand/15 via-transparent to-transparent"
        />
      )}

      {/* Hover Action: Customize Cover */}
      <TooltipProvider>
        <div className="absolute top-3 right-3 opacity-0 transition-opacity group-hover/hero:opacity-100 focus-within:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="自定义封面"
                onClick={onOpenCoverDialog}
                className="h-8 w-8 bg-bg-surface/80 text-text-base backdrop-blur-sm hover:bg-bg-surface"
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{hasCustomCover ? "更换自定义封面" : "自定义封面"}</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch">
        {/* Custom Cover or Dynamic Cover Mosaic */}
        <div className="relative size-32 shrink-0 sm:size-36">
          {previewableCoverUrl ? (
            <Dialog>
              <DialogTrigger
                aria-label="查看封面"
                className={cn(
                  "group relative flex h-full w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-elevated shadow-[var(--shadow-heavy)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-base",
                )}
              >
                <img
                  src={previewableCoverUrl}
                  alt="我喜欢封面"
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-x-0 bottom-2.5 mx-auto w-fit rounded-[var(--radius-control)] bg-bg-surface/90 px-2.5 py-0.5 text-[0.75rem] font-medium text-text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  查看封面
                </span>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="w-fit max-w-[90vw] overflow-hidden rounded-[var(--radius-overlay)] p-0 [&>button]:bg-bg-surface/90 [&>button]:text-text-base"
              >
                <DialogTitle className="sr-only">我喜欢 封面</DialogTitle>
                <img
                  src={previewableCoverUrl}
                  alt="我喜欢封面"
                  className="max-h-[85vh] w-[min(85vh,90vw)] object-contain"
                />
              </DialogContent>
            </Dialog>
          ) : (
            <div className="h-full w-full overflow-hidden rounded-[var(--radius-media)] bg-bg-card-elevated shadow-[var(--shadow-heavy)]">
              {mosaicTracks.length >= 4 ? (
                <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 bg-bg-surface">
                  {mosaicTracks.map((track) => (
                    <TrackCover
                      key={track.id}
                      trackId={track.source === "local" || track.hasCover ? track.id : undefined}
                      remoteCoverUrl={track.coverUrl}
                      alt=""
                      className="h-full w-full rounded-none"
                      iconClassName="h-5 w-5"
                    />
                  ))}
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand/25 to-bg-card-elevated">
                  <Heart className="size-12 fill-brand text-brand" />
                </div>
              )}
            </div>
          )}

          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -bottom-2 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-on-brand shadow-[var(--shadow-medium)]"
          >
            <Heart className="h-4 w-4 fill-current" />
          </span>
        </div>

        {/* Title, Meta & Action Row */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 py-1">
          <div className="space-y-1.5">
            <h1 className="font-[family-name:var(--font-title)] text-[1.75rem] font-bold leading-tight text-text-bright">
              我喜欢
            </h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-text-secondary tabular-nums">
              <span>{summary.total} 首歌曲</span>
              <span className="text-text-muted">·</span>
              <span>{likedArtistCount} 位艺术家</span>
              <span className="text-text-muted">·</span>
              <span>{likedAlbumCount} 张专辑</span>
              {summary.totalDurationSec > 0 ? (
                <>
                  <span className="text-text-muted">·</span>
                  <span>{formatCollectionDuration(summary.totalDurationSec)}</span>
                </>
              ) : null}
            </p>
          </div>

          {activeTab === "tracks" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TooltipProvider>
                <div className="flex items-center gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="icon"
                        aria-label="播放全部"
                        disabled={tracks.length === 0}
                        onClick={onPlayAll}
                      >
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>播放全部</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="icon"
                        aria-label="随机播放"
                        disabled={tracks.length === 0}
                        onClick={onShufflePlay}
                      >
                        <Shuffle className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>随机播放</TooltipContent>
                  </Tooltip>

                  {downloadableCount > 0 ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="icon"
                          aria-label="批量下载在线歌曲"
                          onClick={onOpenBatchDownload}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>批量下载 ({downloadableCount} 首在线)</TooltipContent>
                    </Tooltip>
                  ) : null}
                </div>
              </TooltipProvider>

              {/* View Mode Toggle: Editorial Cards vs Cover Wall */}
              {tracks.length > 0 ? (
                <Tabs
                  value={viewMode}
                  onValueChange={(value) => onChangeViewMode(value as LikedViewMode)}
                >
                  <TabsList aria-label="视图模式">
                    <TabsTrigger value="cards">
                      <Rows3 className="h-3.5 w-3.5" />
                      画廊卡片
                    </TabsTrigger>
                    <TabsTrigger value="wall">
                      <LayoutGrid className="h-3.5 w-3.5" />
                      封面墙
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
