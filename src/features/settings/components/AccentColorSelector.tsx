import { Check, Palette, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { ResolvedTheme } from "@/features/settings/hooks/use-theme";
import {
  ACCENT_PRESETS,
  type AccentColorPreference,
  type AccentPresetId,
  computeOnBrandColor,
  hexToHsl,
  hslToHex,
  normalizeHexColor,
  resolveAccentTokens,
} from "@/features/settings/utils/color-theme";
import { cn } from "@/lib/utils";

export interface AccentColorSelectorProps {
  preference: AccentColorPreference;
  resolvedTheme: ResolvedTheme;
  onSelectPreset: (presetId: AccentPresetId) => void;
  onSelectCustomHex: (hex: string) => boolean;
  onReset: () => void;
}

export function AccentColorSelector({
  preference,
  resolvedTheme,
  onSelectPreset,
  onSelectCustomHex,
  onReset,
}: AccentColorSelectorProps) {
  const activeTokens = resolveAccentTokens(preference, resolvedTheme);
  const [hexDraft, setHexDraft] = useState(activeTokens.brand);
  const [hsl, setHsl] = useState(() => hexToHsl(activeTokens.brand));

  useEffect(() => {
    setHexDraft(activeTokens.brand);
    setHsl(hexToHsl(activeTokens.brand));
  }, [activeTokens.brand]);

  const handleHslChange = (patch: Partial<{ h: number; s: number; l: number }>) => {
    const next = { ...hsl, ...patch };
    setHsl(next);
    const nextHex = hslToHex(next);
    setHexDraft(nextHex);
    onSelectCustomHex(nextHex);
  };

  const handleHexInputChange = (value: string) => {
    setHexDraft(value);
    const normalized = normalizeHexColor(value);
    if (normalized) {
      setHsl(hexToHsl(normalized));
      onSelectCustomHex(normalized);
    }
  };

  const isDefault = preference.mode === "preset" && preference.presetId === "spotify";
  const isCustom = preference.mode === "custom";

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">主题色</h2>

      <TooltipProvider>
        <div className="flex flex-wrap items-center gap-2">
          {!isDefault ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="恢复默认主题色"
                  onClick={onReset}
                  className="h-8 w-8 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>恢复默认主题色</TooltipContent>
            </Tooltip>
          ) : null}

          <div
            role="radiogroup"
            aria-label="预设主题色"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-bg-interactive p-1.5"
          >
            {ACCENT_PRESETS.map((preset) => {
              const color = preset[resolvedTheme];
              const active = preference.mode === "preset" && preference.presetId === preset.id;
              const checkColor = computeOnBrandColor(color);
              return (
                <Tooltip key={preset.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={preset.label}
                      onClick={() => onSelectPreset(preset.id)}
                      style={{ backgroundColor: color, color: checkColor }}
                      className={cn(
                        "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-base",
                        active && "ring-2 ring-text-base ring-offset-2 ring-offset-bg-interactive",
                      )}
                    >
                      {active ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : null}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{preset.label}</TooltipContent>
                </Tooltip>
              );
            })}

            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="自定义主题色"
                      style={
                        isCustom
                          ? {
                              backgroundColor: activeTokens.brand,
                              color: activeTokens.onBrand,
                            }
                          : undefined
                      }
                      className={cn(
                        "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-base",
                        isCustom
                          ? "ring-2 ring-text-base ring-offset-2 ring-offset-bg-interactive"
                          : "bg-bg-card-elevated text-text-muted hover:text-text-base",
                      )}
                    >
                      <Palette className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>自定义颜色</TooltipContent>
              </Tooltip>

              <PopoverContent className="w-[264px] space-y-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[0.8125rem] font-bold text-text-base">自定义主题色</span>
                  <span
                    style={{
                      backgroundColor: activeTokens.brand,
                      color: activeTokens.onBrand,
                    }}
                    className="rounded-full px-2.5 py-0.5 font-mono text-[0.6875rem] font-bold uppercase"
                  >
                    {activeTokens.brand}
                  </span>
                </div>

                {/* Hue */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[0.75rem] text-text-muted">
                    <span>色相</span>
                    <span className="tabular-nums">{hsl.h}°</span>
                  </div>
                  <div
                    className="rounded-full px-1.5"
                    style={{
                      background:
                        "linear-gradient(to right, #ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)",
                    }}
                  >
                    <Slider
                      aria-label="色相"
                      min={0}
                      max={360}
                      step={1}
                      value={[hsl.h]}
                      onValueChange={([next]) => {
                        if (typeof next === "number") handleHslChange({ h: next });
                      }}
                      className="[&_[data-slot=slider-range]]:bg-transparent [&_[data-slot=slider-thumb]]:opacity-100 [&_[data-slot=slider-track]]:bg-transparent"
                    />
                  </div>
                </div>

                {/* Saturation */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[0.75rem] text-text-muted">
                    <span>饱和度</span>
                    <span className="tabular-nums">{hsl.s}%</span>
                  </div>
                  <Slider
                    aria-label="饱和度"
                    min={15}
                    max={100}
                    step={1}
                    value={[hsl.s]}
                    onValueChange={([next]) => {
                      if (typeof next === "number") handleHslChange({ s: next });
                    }}
                    className="[&_[data-slot=slider-thumb]]:opacity-100"
                  />
                </div>

                {/* Lightness */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[0.75rem] text-text-muted">
                    <span>明度</span>
                    <span className="tabular-nums">{hsl.l}%</span>
                  </div>
                  <Slider
                    aria-label="明度"
                    min={20}
                    max={80}
                    step={1}
                    value={[hsl.l]}
                    onValueChange={([next]) => {
                      if (typeof next === "number") handleHslChange({ l: next });
                    }}
                    className="[&_[data-slot=slider-thumb]]:opacity-100"
                  />
                </div>

                {/* Exact Hex Input */}
                <div className="flex items-center gap-2 pt-1">
                  <Input
                    aria-label="十六进制色值"
                    value={hexDraft}
                    onChange={(event) => handleHexInputChange(event.target.value)}
                    placeholder="#1ed760"
                    className="h-8 flex-1 rounded-[var(--radius-control)] bg-bg-interactive px-3.5 font-mono text-[0.75rem] uppercase shadow-none"
                  />
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </TooltipProvider>
    </section>
  );
}
