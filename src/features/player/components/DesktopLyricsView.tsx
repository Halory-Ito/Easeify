import { GripVertical, Lock, LockOpen, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useDesktopLyricsWindowClient } from "@/features/player/hooks/use-desktop-lyrics";
import { computeYrcWordProgress } from "@/features/player/utils/yrc-parser";
import { cn } from "@/lib/utils";

const MAIN_TEXT_SHADOW = "0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.35)";
const KARAOKE_DROP_SHADOW = "drop-shadow(0 1px 3px rgba(0, 0, 0, 0.45))";
const SUB_TEXT_SHADOW = "0 1px 3px rgba(0, 0, 0, 0.48)";

export function DesktopLyricsView() {
  const { settings, snapshot, displayTimeSec, lockedHovered, sendCommand, setLocked } =
    useDesktopLyricsWindowClient();
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (settings.locked) {
      setHovered(false);
    }
  }, [settings.locked]);

  const showChrome = hovered && !settings.locked;
  const showUnlockPill = settings.locked && lockedHovered;
  const alignClass =
    settings.align === "left"
      ? "text-left"
      : settings.align === "right"
        ? "text-right"
        : "text-center";

  const showKaraoke = settings.karaoke && snapshot.yrcLine !== null;
  const trackLabel = snapshot.artist ? `${snapshot.title} · ${snapshot.artist}` : snapshot.title;

  const handleUnlock = () => {
    setHovered(true);
    void setLocked(false);
  };

  return (
    <div
      onMouseEnter={() => {
        if (!settings.locked) setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-screen w-screen flex-col justify-center bg-transparent p-2 select-none"
    >
      {settings.locked ? (
        <div
          aria-hidden={!showUnlockPill}
          className={cn(
            "pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2 transition-all duration-150",
            showUnlockPill ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0",
          )}
        >
          <Button
            variant="darkPill"
            aria-label="解锁桌面歌词"
            tabIndex={showUnlockPill ? 0 : -1}
            onClick={handleUnlock}
            className={cn(
              "h-7 w-20 gap-1.5 border border-border-dark/40 bg-bg-base/75 px-0 py-0 text-[0.75rem] font-medium text-text-base shadow-[var(--shadow-medium)] backdrop-blur-lg hover:bg-bg-interactive/90",
              showUnlockPill ? "pointer-events-auto" : "pointer-events-none",
            )}
          >
            <LockOpen className="size-3.5 shrink-0" />
            <span>解锁</span>
          </Button>
        </div>
      ) : null}
      <div
        className={cn(
          "flex h-full w-full flex-col justify-center rounded-[var(--radius-overlay)] px-4 pt-2 pb-3 transition-all duration-200",
          showChrome
            ? "bg-bg-base/70 shadow-[var(--shadow-medium)] backdrop-blur-lg"
            : "bg-transparent shadow-none",
        )}
      >
        {/* Hover Control Bar */}
        <div
          className={cn(
            "mb-2 flex items-center justify-between gap-2 pb-1.5 transition-all duration-150",
            showChrome
              ? "translate-y-0 border-b border-border-dark/35 opacity-100"
              : "pointer-events-none -translate-y-1 border-b border-transparent opacity-0",
          )}
        >
          <div
            data-tauri-drag-region
            className="flex min-w-0 flex-1 cursor-grab items-center gap-1.5 active:cursor-grabbing"
          >
            <GripVertical
              aria-hidden="true"
              className="pointer-events-none size-3.5 shrink-0 text-text-muted"
            />
            <span className="pointer-events-none truncate text-[0.75rem] font-medium text-text-secondary">
              {trackLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="icon"
              aria-label="上一首"
              disabled={!snapshot.trackId}
              onClick={() => sendCommand({ type: "prev" })}
              className="h-6 w-6 text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base"
            >
              <SkipBack className="size-3.5 fill-current" />
            </Button>
            <Button
              variant="icon"
              aria-label={snapshot.isPlaying ? "暂停" : "播放"}
              disabled={!snapshot.trackId}
              onClick={() => sendCommand({ type: "toggle-play" })}
              className="h-6 w-6 text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base"
            >
              {snapshot.isPlaying ? (
                <Pause className="size-3.5 fill-current" />
              ) : (
                <Play className="ml-0.5 size-3.5 fill-current" />
              )}
            </Button>
            <Button
              variant="icon"
              aria-label="下一首"
              disabled={!snapshot.trackId}
              onClick={() => sendCommand({ type: "next" })}
              className="h-6 w-6 text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base"
            >
              <SkipForward className="size-3.5 fill-current" />
            </Button>

            <span className="mx-1 h-3 w-px bg-border-dark/60" aria-hidden="true" />

            <Button
              variant="icon"
              aria-label="切换译文显示"
              aria-pressed={settings.layout === "trans"}
              disabled={!snapshot.hasTranslation}
              onClick={() =>
                sendCommand({
                  type: "set-layout",
                  layout: settings.layout === "trans" ? "single" : "trans",
                })
              }
              className={cn(
                "h-6 w-6 text-[0.6875rem] font-bold",
                settings.layout === "trans" && snapshot.hasTranslation
                  ? "bg-brand text-on-brand hover:bg-brand hover:text-on-brand"
                  : "text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base",
              )}
            >
              译
            </Button>
            <Button
              variant="icon"
              aria-label="切换罗马音显示"
              aria-pressed={settings.layout === "roma"}
              disabled={!snapshot.hasRomanization}
              onClick={() =>
                sendCommand({
                  type: "set-layout",
                  layout: settings.layout === "roma" ? "single" : "roma",
                })
              }
              className={cn(
                "h-6 w-6 text-[0.6875rem] font-bold",
                settings.layout === "roma" && snapshot.hasRomanization
                  ? "bg-brand text-on-brand hover:bg-brand hover:text-on-brand"
                  : "text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base",
              )}
            >
              音
            </Button>

            <span className="mx-1 h-3 w-px bg-border-dark/60" aria-hidden="true" />

            <Button
              variant="icon"
              aria-label="减小歌词字号"
              onClick={() => sendCommand({ type: "adjust-font-size", delta: -2 })}
              className="h-6 px-1.5 text-[0.6875rem] font-bold text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base"
            >
              A-
            </Button>
            <Button
              variant="icon"
              aria-label="增大歌词字号"
              onClick={() => sendCommand({ type: "adjust-font-size", delta: 2 })}
              className="h-6 px-1.5 text-[0.6875rem] font-bold text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base"
            >
              A+
            </Button>

            <Button
              variant="icon"
              aria-label="锁定桌面歌词（鼠标穿透）"
              onClick={() => void setLocked(true)}
              className="h-6 w-6 text-text-secondary hover:bg-bg-interactive/80 hover:text-text-base"
            >
              <Lock className="size-3.5" />
            </Button>
            <Button
              variant="icon"
              aria-label="关闭桌面歌词"
              onClick={() => sendCommand({ type: "close" })}
              className="h-6 w-6 text-text-secondary hover:bg-negative hover:text-on-negative"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* Lyrics Stage */}
        <div
          data-tauri-drag-region={!settings.locked ? true : undefined}
          className={cn(
            "flex min-h-0 flex-1 flex-col justify-center gap-1.5 overflow-hidden",
            !settings.locked && "cursor-grab active:cursor-grabbing",
            !snapshot.dualAlternate && alignClass,
          )}
        >
          <p
            key={snapshot.lineKey}
            style={{
              fontSize: `${settings.fontSize / 16}rem`,
              textShadow: showKaraoke ? undefined : MAIN_TEXT_SHADOW,
            }}
            className={cn(
              "pointer-events-none truncate font-[family-name:var(--font-title)] leading-snug font-bold tracking-tight text-brand",
              snapshot.dualAlternate && "pl-2 text-left",
            )}
          >
            {showKaraoke && snapshot.yrcLine ? (
              <span style={{ filter: KARAOKE_DROP_SHADOW }}>
                {snapshot.yrcLine.words.map((word, idx) => {
                  const pct = Math.round(computeYrcWordProgress(word, displayTimeSec) * 100);
                  return (
                    <span
                      key={`${word.startSec}-${idx}`}
                      style={{
                        backgroundImage: `linear-gradient(90deg, var(--color-brand) ${pct}%, rgba(255, 255, 255, 0.88) ${pct}%)`,
                        WebkitBackgroundClip: "text",
                        backgroundClip: "text",
                        color: "transparent",
                      }}
                    >
                      {word.text}
                    </span>
                  );
                })}
              </span>
            ) : (
              snapshot.mainText
            )}
          </p>

          {snapshot.subText ? (
            <p
              style={{
                fontSize: `${Math.max(12, Math.round(settings.fontSize * 0.58)) / 16}rem`,
                textShadow: SUB_TEXT_SHADOW,
              }}
              className={cn(
                "pointer-events-none truncate leading-snug font-semibold",
                snapshot.subMuted ? "text-text-secondary/90" : "text-text-bright/95",
                snapshot.dualAlternate && "pr-2 text-right",
              )}
            >
              {snapshot.subText}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
