import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTrackLyrics } from "@/features/local-music/hooks/use-local-music";
import { useOnlineLyricsSync } from "@/features/netease/hooks/use-online-lyrics";
import { findActiveLyricIndex } from "@/features/local-music/utils/lrc-parser";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import {
  useCanScrapeTrack,
  useScrapeTrackMutation,
} from "@/features/scraper/hooks/use-metadata-scraper";
import { useShellPadding } from "@/features/settings/hooks/use-shell-padding";
import { cn } from "@/lib/utils";
import { layers } from "@/features/player/utils/lyric-layers";

const labels = { 原: "原文", 译: "译文", 音: "罗马音" };

export function LyricPanel() {
  const showLyrics = usePlayerStore((s) => s.panel === "lyrics");
  const setShowLyrics = usePlayerStore((s) => s.setShowLyrics);
  const removeShellPadding = useShellPadding((state) => state.removePadding);
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const currentTime = usePlayerStore((s) => s.currentTime);

  const { lyrics, isLoading: localLoading, toggle } = useTrackLyrics(currentTrack?.id);
  const onlineLyrics = useOnlineLyricsSync(currentTrack, showLyrics);
  const isLoading = localLoading || (lyrics.lines.length === 0 && onlineLyrics.isFetching);
  const canScrape = useCanScrapeTrack(currentTrack);
  const scrapeTrack = useScrapeTrackMutation();
  const activeIndex = useMemo(
    () => findActiveLyricIndex(lyrics.lines, currentTime),
    [lyrics.lines, currentTime],
  );

  const activeLineRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!showLyrics || activeIndex < 0) return;
    activeLineRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
  }, [activeIndex, showLyrics, lyrics]);

  if (!showLyrics) {
    return null;
  }

  return (
    <aside
      className={cn(
        "flex w-full shrink-0 flex-col overflow-hidden bg-bg-panel",
        removeShellPadding
          ? "rounded-none shadow-none"
          : "rounded-[var(--radius-surface)] shadow-[var(--shadow-heavy)]",
      )}
    >
      <div className="flex items-center gap-1.5 px-3 py-2.5">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="关闭歌词面板"
                onClick={() => setShowLyrics(false)}
                className="h-7 w-7"
              >
                <X className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>关闭歌词面板</TooltipContent>
          </Tooltip>

          {currentTrack && canScrape ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="刮削当前歌曲歌词与封面"
                  disabled={scrapeTrack.isPending}
                  onClick={() => scrapeTrack.mutate(currentTrack)}
                  className="h-7 w-7"
                >
                  {scrapeTrack.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>刮削歌词与封面</TooltipContent>
            </Tooltip>
          ) : null}
        </TooltipProvider>
      </div>

      {!currentTrack ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-[0.875rem] text-text-muted">
          选择一首歌曲开始播放即可查看同步歌词。
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* Lyrics Scroll Container */}
          <div className="flex-1 overflow-y-auto px-4 py-5">
            {isLoading ? (
              <LoadingIndicator
                label="正在加载歌词"
                className="w-full py-12 text-[0.8125rem] text-text-muted"
              />
            ) : lyrics.lines.length === 0 ? (
              <div className="empty-state min-h-full">
                <p className="text-[0.875rem] font-bold text-text-secondary">暂无歌词</p>
                <p className="mt-1 text-[0.75rem] text-text-muted">
                  {currentTrack.source === "netease"
                    ? "网易云音乐暂未提供该曲目的歌词。"
                    : "该音频未包含内嵌歌词，也没有匹配到同名 .lrc 文件。"}
                </p>
              </div>
            ) : (
              <div className="space-y-3 pb-16">
                {lyrics.lines.map((line, idx) => {
                  const isActive = idx === activeIndex;
                  const canSeek = line.timeSec !== null;
                  return (
                    <Button
                      variant="icon"
                      key={`${line.timeSec ?? "plain"}-${idx}`}
                      type="button"
                      disabled={!canSeek}
                      onClick={() => {
                        if (line.timeSec !== null) {
                          audioEngine.seek(line.timeSec);
                        }
                      }}
                      className={cn(
                        "block h-auto w-full whitespace-normal text-left text-[0.9375rem] leading-relaxed transition-colors duration-200 hover:bg-transparent disabled:opacity-100",
                        canSeek && "cursor-pointer hover:text-text-base",
                        isActive
                          ? "font-bold text-text-bright"
                          : lyrics.synced
                            ? "text-text-muted"
                            : "text-text-secondary",
                      )}
                    >
                      <span
                        ref={isActive ? activeLineRef : undefined}
                        className={cn(
                          "block origin-left break-words motion-safe:w-[92%] motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]",
                          isActive && "motion-safe:scale-108",
                        )}
                      >
                        {line.text}
                      </span>
                      {line.extra.map((text, index) => (
                        <span key={index} className="mt-1 block text-[0.8125rem] font-normal">
                          {text}
                        </span>
                      ))}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
          {lyrics.lines.length > 0 && (
            <div
              role="group"
              aria-label="歌词显示"
              className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1 rounded-[var(--radius-control)] bg-bg-overlay p-1 shadow-[var(--shadow-medium)]"
            >
              {layers.map((key) => {
                const active = lyrics.active.includes(key);
                const available = lyrics.available.includes(key);
                return (
                  <Button
                    key={key}
                    variant="icon"
                    aria-label={labels[key]}
                    aria-pressed={active}
                    disabled={!available}
                    onClick={() => toggle(key)}
                    className={cn(
                      "h-8 w-8 text-sm font-bold",
                      active && "bg-brand text-on-brand hover:bg-brand hover:text-on-brand",
                    )}
                  >
                    {key}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
