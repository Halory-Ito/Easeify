import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DEFAULT_UI_FONT_SIZE,
  MAX_UI_FONT_SIZE,
  MIN_UI_FONT_SIZE,
  UI_FONT_SIZE_STEP,
} from "@/features/settings/utils/font-size";

export interface FontSizeSelectorProps {
  fontSize: number;
  onChange: (nextSize: number) => void;
  onReset: () => void;
}

export function FontSizeSelector({ fontSize, onChange, onReset }: FontSizeSelectorProps) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">字体大小</h2>

      <div className="flex items-center gap-2">
        {fontSize !== DEFAULT_UI_FONT_SIZE ? (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="恢复默认字号"
                  onClick={onReset}
                  className="h-9 w-9 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>恢复默认字号</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : null}

        <div className="inline-flex h-9 items-center gap-3 rounded-[var(--radius-control)] bg-bg-interactive px-4">
          <span
            aria-hidden="true"
            className="text-[0.75rem] font-medium text-text-muted select-none"
          >
            A
          </span>

          <Slider
            aria-label="页面字体大小"
            min={MIN_UI_FONT_SIZE}
            max={MAX_UI_FONT_SIZE}
            step={UI_FONT_SIZE_STEP}
            value={[fontSize]}
            onValueChange={(values) => {
              const next = values[0];
              if (next !== undefined) {
                onChange(next);
              }
            }}
            className="w-[128px] [&_[data-slot=slider-thumb]]:opacity-100"
          />

          <span aria-hidden="true" className="text-[1rem] font-medium text-text-muted select-none">
            A
          </span>

          <span className="w-10 text-right text-[0.8125rem] font-medium text-text-base tabular-nums">
            {fontSize}px
          </span>
        </div>
      </div>
    </section>
  );
}
