import {
  Download,
  Lock,
  MicVocal,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useState } from "react";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ArtistLinks } from "@/features/catalog/components/CatalogLinks";
import { useIsTrackLiked, useLibraryActions } from "@/features/library/hooks/use-local-library";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { openDownloadDialog } from "@/features/netease/hooks/use-download-dialog";
import { useDesktopLyricsStore } from "@/features/player/hooks/use-desktop-lyrics";
import { usePlayerPlaybackSync } from "@/features/player/hooks/use-player-playback";
import { useFullscreenPlayer } from "@/features/player/hooks/use-fullscreen-player";
import { QualitySwitcher } from "@/features/player/components/QualitySwitcher";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { isTauriRuntime } from "@/lib/tauri";
import { cn, formatDuration } from "@/lib/utils";

export function PlayerBar() {
  usePlayerPlaybackSync();
  const { open: fullscreen, toggle: toggleFullscreen } = useFullscreenPlayer();
  const fullscreenLabel = fullscreen ? "退出全屏播放" : "全屏播放";

  const currentTrack = usePlayerStore(selectCurrentTrack);
  const currentTrackLiked = useIsTrackLiked(currentTrack?.id);
  const { toggleLikeTrack } = useLibraryActions();
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const effectiveVolume = muted ? 0 : volume;
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const showLyrics = usePlayerStore((s) => s.panel === "lyrics");
  const showQueue = usePlayerStore((s) => s.panel === "queue");
  const toggleQueue = usePlayerStore((s) => s.toggleQueue);
  const playbackError = usePlayerStore((s) => s.playbackError);

  const [tauriDesktop, setTauriDesktop] = useState(false);
  useEffect(() => {
    setTauriDesktop(isTauriRuntime());
  }, []);
  const desktopLyricsOpen = useDesktopLyricsStore((s) => s.open);
  const desktopLyricsLocked = useDesktopLyricsStore((s) => s.settings.locked);
  const toggleDesktopLyrics = useDesktopLyricsStore((s) => s.toggleOpen);
  const toggleDesktopLyricsLocked = useDesktopLyricsStore((s) => s.toggleLocked);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const toggleLyrics = usePlayerStore((s) => s.toggleLyrics);

  const handleTogglePlay = () => {
    if (!currentTrack) return;
    if (isPlaying) {
      audioEngine.pause();
    } else {
      audioEngine.play();
    }
    togglePlay();
  };

  const handleSeek = (value: number) => {
    audioEngine.seek(value);
  };

  const handleVolumeChange = (value: number) => {
    setVolume(value);
    audioEngine.setVolume(value, value <= 0);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    toggleMute();
    audioEngine.setVolume(volume, nextMuted);
  };

  const repeatLabel =
    repeatMode === "one" ? "单曲循环" : repeatMode === "all" ? "列表循环" : "关闭循环";

  return (
    <TooltipProvider>
      <footer className="grid h-[84px] shrink-0 grid-cols-[minmax(200px,1.1fr)_minmax(280px,2fr)_minmax(180px,1fr)] items-center gap-4 bg-bg-bar px-4">
        {/* Left: Current Track + Cover */}
        <div className="flex min-w-0 items-center gap-3">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label={fullscreenLabel}
                aria-pressed={fullscreen}
                disabled={!currentTrack}
                onClick={toggleFullscreen}
                className="size-14 shrink-0 rounded-[var(--radius-media)] disabled:opacity-100"
              >
                <TrackCover
                  trackId={currentTrack?.id}
                  remoteCoverUrl={currentTrack?.coverUrl}
                  alt={currentTrack?.title ?? "专辑封面"}
                  className="h-14 w-14 rounded-[var(--radius-media)]"
                  iconClassName="h-6 w-6"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{fullscreenLabel}</TooltipContent>
          </Tooltip>
          <div className="min-w-0 flex-1">
            {currentTrack ? (
              <p className="truncate text-[0.875rem] font-bold text-text-base">
                {currentTrack.title}
              </p>
            ) : null}
            {playbackError ? (
              <p className="truncate text-[0.75rem] text-negative">{playbackError}</p>
            ) : currentTrack ? (
              <ArtistLinks
                artists={currentTrack.artists}
                className="block text-[0.75rem] text-text-muted"
              />
            ) : null}
          </div>
        </div>

        {/* Center: Transport Controls + Scrubber */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="随机播放"
                  onClick={toggleShuffle}
                  className={cn(shuffle && "text-brand hover:text-brand")}
                >
                  <Shuffle className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{shuffle ? "关闭随机播放" : "随机播放"}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="上一首"
                  onClick={prevTrack}
                  disabled={!currentTrack}
                >
                  <SkipBack className="h-4 w-4 fill-current" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>上一首</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label={isPlaying ? "暂停" : "播放"}
                  onClick={handleTogglePlay}
                  disabled={!currentTrack}
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isPlaying ? "暂停" : "播放"}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="下一首"
                  onClick={nextTrack}
                  disabled={!currentTrack}
                >
                  <SkipForward className="h-4 w-4 fill-current" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>下一首</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label={repeatLabel}
                  onClick={cycleRepeatMode}
                  className={cn(repeatMode !== "off" && "text-brand hover:text-brand")}
                >
                  {repeatMode === "one" ? (
                    <Repeat1 className="h-4 w-4" />
                  ) : (
                    <Repeat className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{repeatLabel}</TooltipContent>
            </Tooltip>
          </div>

          <div className="flex w-full max-w-[540px] items-center gap-2">
            <span className="w-9 text-right text-[0.6875rem] tabular-nums text-text-muted">
              {formatDuration(currentTime)}
            </span>
            <Slider
              aria-label="播放进度"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.5}
              value={[Math.min(currentTime, duration > 0 ? duration : 100)]}
              disabled={!currentTrack || duration <= 0}
              onValueChange={([next]) => {
                if (typeof next === "number") handleSeek(next);
              }}
              className="flex-1"
            />
            <span className="w-9 text-[0.6875rem] tabular-nums text-text-muted">
              {formatDuration(duration)}
            </span>
          </div>
        </div>

        {/* Right: Quality, like, download, lyrics, queue and volume */}
        <div className="flex items-center justify-end gap-1">
          <QualitySwitcher />
          {currentTrack ? (
            <LikeTrackButton
              liked={currentTrackLiked}
              trackTitle={currentTrack.title}
              onToggle={() => void toggleLikeTrack(currentTrack)}
              className="h-9 w-9"
            />
          ) : null}
          {currentTrack?.source === "netease" ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="下载歌曲"
                  onClick={() =>
                    openDownloadDialog(currentTrack, usePlayerStore.getState().playlistId)
                  }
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
                aria-label="歌词"
                aria-pressed={showLyrics}
                onClick={toggleLyrics}
                className={cn(showLyrics && "text-brand hover:text-brand")}
              >
                <MicVocal className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{showLyrics ? "收起歌词" : "展开歌词"}</TooltipContent>
          </Tooltip>
          {tauriDesktop ? (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="桌面歌词"
                    aria-pressed={desktopLyricsOpen}
                    onClick={() => void toggleDesktopLyrics()}
                    onContextMenu={(event) => {
                      if (!desktopLyricsOpen) return;
                      event.preventDefault();
                      void toggleDesktopLyricsLocked();
                    }}
                    className={cn(
                      "relative text-[0.75rem] font-bold",
                      desktopLyricsOpen && "text-brand hover:text-brand",
                    )}
                  >
                    <span>词</span>
                    {desktopLyricsOpen && desktopLyricsLocked ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-0.5 bottom-0.5 flex size-3.5 items-center justify-center rounded-full bg-bg-surface text-brand"
                      >
                        <Lock className="size-2.5" />
                      </span>
                    ) : null}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {!desktopLyricsOpen
                    ? "开启桌面歌词"
                    : desktopLyricsLocked
                      ? "关闭桌面歌词（已锁定 · 右键解锁）"
                      : "关闭桌面歌词（右键锁定）"}
                </TooltipContent>
              </Tooltip>

              {desktopLyricsOpen && desktopLyricsLocked ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label="解锁桌面歌词"
                      onClick={() => void toggleDesktopLyricsLocked()}
                      className="text-brand hover:text-brand"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>解锁桌面歌词</TooltipContent>
                </Tooltip>
              ) : null}
            </>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="播放列表"
                aria-pressed={showQueue}
                onClick={toggleQueue}
                className={cn(showQueue && "text-brand hover:text-brand")}
              >
                <ListMusic className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{showQueue ? "收起播放列表" : "展开播放列表"}</TooltipContent>
          </Tooltip>

          <div className="group/volume relative">
            <Button
              variant="icon"
              aria-label={muted ? "取消静音" : "静音"}
              onClick={handleToggleMute}
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </Button>
            <div className="invisible absolute right-0 bottom-full z-50 pb-2 opacity-0 transition-opacity group-hover/volume:visible group-hover/volume:opacity-100 group-has-[:focus-visible]/volume:visible group-has-[:focus-visible]/volume:opacity-100 group-has-[:active]/volume:visible group-has-[:active]/volume:opacity-100">
              <div className="flex items-center gap-3 rounded-[var(--radius-overlay)] bg-bg-overlay px-4 py-3 shadow-[var(--shadow-medium)]">
                <Slider
                  aria-label="音量"
                  min={0}
                  max={1}
                  step={0.01}
                  value={[effectiveVolume]}
                  onValueChange={([next]) => {
                    if (typeof next === "number") handleVolumeChange(next);
                  }}
                  className="w-28"
                />
                <span className="w-[4ch] shrink-0 text-right text-xs tabular-nums text-text-secondary">
                  {Math.round(effectiveVolume * 100)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </TooltipProvider>
  );
}
