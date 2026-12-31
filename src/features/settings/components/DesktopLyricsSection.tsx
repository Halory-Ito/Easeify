import { CircleQuestionMark, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useDesktopLyricsStore } from "@/features/player/hooks/use-desktop-lyrics";
import {
  DESKTOP_LYRICS_MAX_FONT_SIZE,
  DESKTOP_LYRICS_MIN_FONT_SIZE,
  type DesktopLyricsAlign,
  type DesktopLyricsLayout,
} from "@/features/player/utils/desktop-lyrics";
import { isTauriRuntime } from "@/lib/tauri";
import { cn } from "@/lib/utils";

const LAYOUT_OPTIONS: ReadonlyArray<{ value: DesktopLyricsLayout; label: string }> = [
  { value: "trans", label: "原 + 译" },
  { value: "roma", label: "原 + 音" },
  { value: "dual", label: "双行交替" },
  { value: "single", label: "极简单行" },
];

const ALIGN_OPTIONS: ReadonlyArray<{ value: DesktopLyricsAlign; label: string }> = [
  { value: "left", label: "左对齐" },
  { value: "center", label: "居中" },
  { value: "right", label: "右对齐" },
];

export function DesktopLyricsSection() {
  const [tauriDesktop, setTauriDesktop] = useState(false);
  useEffect(() => {
    setTauriDesktop(isTauriRuntime());
  }, []);

  const open = useDesktopLyricsStore((state) => state.open);
  const settings = useDesktopLyricsStore((state) => state.settings);
  const toggleOpen = useDesktopLyricsStore((state) => state.toggleOpen);
  const updateSettings = useDesktopLyricsStore((state) => state.updateSettings);
  const setLocked = useDesktopLyricsStore((state) => state.setLocked);
  const resetBounds = useDesktopLyricsStore((state) => state.resetBounds);

  return (
    <section className="space-y-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <h2>
            <Label
              htmlFor="desktop-lyrics-open-switch"
              className="cursor-pointer text-[0.9375rem] font-bold text-text-base"
            >
              桌面歌词
            </Label>
          </h2>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="icon" aria-label="桌面歌词说明" className="size-6">
                  <CircleQuestionMark aria-hidden="true" className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
                在桌面端显示无边框透明置顶悬浮歌词，支持拖拽移动、悬停播控与鼠标穿透锁定。
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <div className="flex items-center gap-2">
          {settings.bounds ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="重置桌面歌词位置"
                    onClick={() => void resetBounds()}
                    className="h-8 w-8 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>重置窗口位置与大小</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}

          <Switch
            id="desktop-lyrics-open-switch"
            disabled={!tauriDesktop}
            checked={tauriDesktop && open}
            onCheckedChange={() => void toggleOpen()}
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[0.875rem] font-medium text-text-secondary">显示模式</span>
          <div
            role="group"
            aria-label="桌面歌词显示模式"
            className="inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-bg-interactive p-1"
          >
            {LAYOUT_OPTIONS.map((option) => (
              <Button
                key={option.value}
                aria-pressed={settings.layout === option.value}
                onClick={() => updateSettings({ layout: option.value })}
                className={cn(
                  "px-3 py-1 text-[0.8125rem] transition-colors",
                  settings.layout === option.value
                    ? "bg-brand text-on-brand hover:bg-brand"
                    : "bg-transparent font-medium text-text-muted hover:bg-bg-card-elevated hover:text-text-base",
                )}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[0.875rem] font-medium text-text-secondary">对齐方式</span>
          <div
            role="group"
            aria-label="桌面歌词对齐方式"
            className="inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-bg-interactive p-1"
          >
            {ALIGN_OPTIONS.map((option) => (
              <Button
                key={option.value}
                aria-pressed={settings.align === option.value}
                onClick={() => updateSettings({ align: option.value })}
                className={cn(
                  "px-3 py-1 text-[0.8125rem] transition-colors",
                  settings.align === option.value
                    ? "bg-brand text-on-brand hover:bg-brand"
                    : "bg-transparent font-medium text-text-muted hover:bg-bg-card-elevated hover:text-text-base",
                )}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4 text-[0.875rem]">
          <span className="w-24 shrink-0 font-medium text-text-secondary">歌词字号</span>
          <Slider
            aria-label="桌面歌词字号"
            min={DESKTOP_LYRICS_MIN_FONT_SIZE}
            max={DESKTOP_LYRICS_MAX_FONT_SIZE}
            step={2}
            value={[settings.fontSize]}
            onValueChange={([value]) => {
              if (value !== undefined) updateSettings({ fontSize: value });
            }}
            className="min-w-0 flex-1 [&_[data-slot=slider-thumb]]:opacity-100"
          />
          <span className="w-12 text-right text-[0.8125rem] font-medium text-text-base tabular-nums">
            {settings.fontSize}px
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-1">
            <Label
              htmlFor="desktop-lyrics-karaoke-switch"
              className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
            >
              逐字高亮动画
            </Label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="icon" aria-label="逐字高亮说明" className="size-6">
                    <CircleQuestionMark aria-hidden="true" className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
                  歌曲包含网易云逐字歌词（yrc）时，按单字时间轴平滑推进高亮；普通 LRC
                  歌词自动回退为逐行显示。
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <Switch
            id="desktop-lyrics-karaoke-switch"
            checked={settings.karaoke}
            onCheckedChange={(karaoke) => updateSettings({ karaoke })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-1">
            <Label
              htmlFor="desktop-lyrics-lock-switch"
              className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
            >
              锁定鼠标穿透
            </Label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="icon" aria-label="锁定鼠标穿透说明" className="size-6">
                    <CircleQuestionMark aria-hidden="true" className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
                  开启后鼠标点击将直接穿透桌面歌词窗口到底层应用，可悬停歌词窗口顶部点击解锁，或在底部播放栏与此处随时解锁。
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <Switch
            id="desktop-lyrics-lock-switch"
            disabled={!tauriDesktop}
            checked={settings.locked}
            onCheckedChange={(locked) => void setLocked(locked)}
          />
        </div>
      </div>
    </section>
  );
}
