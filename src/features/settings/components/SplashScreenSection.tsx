import { Clapperboard, Film, Image as ImageIcon, Play, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  formatSplashDuration,
  SPLASH_ACCEPT,
  SPLASH_DURATION_STEP_SEC,
  SPLASH_MAX_DURATION_SEC,
  SPLASH_MIN_DURATION_SEC,
  type SplashScreenSettings,
} from "@/features/settings/utils/splash-screen";

export interface SplashScreenSectionProps {
  settings: SplashScreenSettings;
  previewUrl: string;
  busy: boolean;
  error: string;
  onChangeMedia: (file: File | null) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onChangeDuration: (durationSec: number) => void;
  onPreview: () => void;
}

export function SplashScreenSection({
  settings,
  previewUrl,
  busy,
  error,
  onChangeMedia,
  onToggleEnabled,
  onChangeDuration,
  onPreview,
}: SplashScreenSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasMedia = Boolean(settings.mediaKind);

  return (
    <section className="space-y-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[0.9375rem] font-bold text-text-base">启动画面</h2>

        <div className="flex items-center gap-2">
          <Input
            ref={inputRef}
            type="file"
            accept={SPLASH_ACCEPT}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onChangeMedia(file);
            }}
          />

          {hasMedia ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="预览启动画面"
                    className="bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                    disabled={busy}
                    onClick={onPreview}
                  >
                    <Play aria-hidden="true" className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>预览启动画面</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="移除启动画面"
                    className="bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-negative"
                    disabled={busy}
                    onClick={() => onChangeMedia(null)}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>移除启动画面</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}

          <Button
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="px-4 py-1.5 text-[0.8125rem]"
          >
            <Clapperboard aria-hidden="true" className="size-4" />
            <span>{hasMedia ? "更换图片 / 视频" : "选择图片 / 视频"}</span>
          </Button>
        </div>
      </div>

      {hasMedia ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-surface)] bg-bg-interactive/60 p-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-surface">
                {previewUrl ? (
                  settings.mediaKind === "video" ? (
                    <video
                      src={previewUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt={settings.fileName || "启动画面预览"}
                      className="h-full w-full object-cover"
                    />
                  )
                ) : settings.mediaKind === "video" ? (
                  <Film aria-hidden="true" className="size-4 text-text-muted" />
                ) : (
                  <ImageIcon aria-hidden="true" className="size-4 text-text-muted" />
                )}
              </div>

              <div className="min-w-0">
                <p className="truncate text-[0.875rem] font-medium text-text-base">
                  {settings.fileName || "自定义启动画面"}
                </p>
                <p className="text-[0.75rem] text-text-muted">
                  {settings.mediaKind === "video" ? "视频素材" : "图片素材"}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5 pr-1">
              <Label
                htmlFor="splash-screen-enabled"
                className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
              >
                启动时显示
              </Label>
              <Switch
                id="splash-screen-enabled"
                checked={settings.enabled}
                disabled={busy}
                onCheckedChange={onToggleEnabled}
              />
            </div>
          </div>

          <div className="flex items-center gap-4 text-[0.875rem]">
            <span className="w-24 shrink-0 font-medium text-text-secondary">持续时长</span>
            <Slider
              aria-label="启动画面持续时长"
              min={SPLASH_MIN_DURATION_SEC}
              max={SPLASH_MAX_DURATION_SEC}
              step={SPLASH_DURATION_STEP_SEC}
              value={[settings.durationSec]}
              onValueChange={([value]) => {
                if (value !== undefined) onChangeDuration(value);
              }}
              className="min-w-0 flex-1 [&_[data-slot=slider-thumb]]:opacity-100"
            />
            <span className="w-12 text-right text-[0.8125rem] font-medium text-text-base tabular-nums">
              {formatSplashDuration(settings.durationSec)}
            </span>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-[0.8125rem] text-negative">
          {error}
        </p>
      ) : null}
    </section>
  );
}
