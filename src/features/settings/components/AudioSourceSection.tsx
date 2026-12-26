import { CircleQuestionMark } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AUDIO_QUALITY_OPTIONS,
  type AudioSourceSettings,
} from "@/features/settings/hooks/use-audio-source";
import type { NeteaseAudioLevel } from "@/lib/netease";
import { cn } from "@/lib/utils";

export interface AudioSourceSectionProps {
  settings: AudioSourceSettings;
  hasCookie: boolean;
  onChangeQuality: (quality: NeteaseAudioLevel) => void;
  onTogglePreferLocal: (preferLocal: boolean) => void;
}

export function AudioSourceSection({
  settings,
  hasCookie,
  onChangeQuality,
  onTogglePreferLocal,
}: AudioSourceSectionProps) {
  return (
    <section className="space-y-3 py-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <h2 className="text-[0.9375rem] font-bold text-text-base">在线音源</h2>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="icon" aria-label="在线音源说明" className="size-6">
                  <CircleQuestionMark aria-hidden="true" className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
                {hasCookie
                  ? "当前使用网易云音乐作为在线音源，复用已配置的 MUSIC_U Cookie 解锁完整曲库与高音质。"
                  : "当前使用网易云音乐作为在线音源；未配置 Cookie 时仅可试听部分歌曲，配置 MUSIC_U Cookie 后可解锁完整曲库与高音质。"}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <div
          role="group"
          aria-label="在线音质"
          className="flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-bg-interactive p-1"
        >
          {AUDIO_QUALITY_OPTIONS.map((option) => {
            const active = settings.quality === option.value;
            return (
              <Button
                key={option.value}
                aria-pressed={active}
                onClick={() => onChangeQuality(option.value)}
                className={cn(
                  "px-3 py-1.5 text-[0.8125rem]",
                  active
                    ? "bg-brand text-on-brand hover:bg-brand"
                    : "bg-transparent font-medium text-text-secondary hover:bg-bg-card-elevated hover:text-text-base",
                )}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-1">
          <Label
            htmlFor="prefer-local-switch"
            className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
          >
            优先播放本地已匹配曲目
          </Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="icon" aria-label="优先本地播放说明" className="size-6">
                  <CircleQuestionMark aria-hidden="true" className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
                在搜索和推荐歌单中，如果本地曲库已存在匹配歌曲，优先播放本地音频文件。
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <Switch
          id="prefer-local-switch"
          checked={settings.preferLocal}
          onCheckedChange={onTogglePreferLocal}
        />
      </div>
    </section>
  );
}
