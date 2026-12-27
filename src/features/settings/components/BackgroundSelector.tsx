import { useRef } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ImagePlus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/slider";
import { useBackground } from "../hooks/use-background";

export function BackgroundSelector() {
  const input = useRef<HTMLInputElement>(null);
  const { url, effects, busy, error, changeImage, adjust } = useBackground();
  return (
    <section className="space-y-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[0.9375rem] font-bold text-text-base">全局背景</h2>
        <div className="flex items-center gap-2">
          <Input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void changeImage(file);
            }}
          />
          {url && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="移除背景图片"
                    className="bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-negative"
                    disabled={busy}
                    onClick={() => void changeImage(null)}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>移除背景图片</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <Button
            disabled={busy}
            onClick={() => input.current?.click()}
            className="px-4 py-1.5 text-[0.8125rem]"
          >
            <ImagePlus className="size-4" />
            {url ? "更换图片" : "选择图片"}
          </Button>
        </div>
      </div>
      {url &&
        (["blur", "mask"] as const).map((field) => {
          const blur = field === "blur";
          const label = blur ? "模糊度" : "遮罩不透明度";
          return (
            <div key={field} className="flex items-center gap-4 text-[0.875rem]">
              <span className="w-24 shrink-0 font-medium text-text-secondary">{label}</span>
              <Slider
                aria-label={label}
                max={blur ? 40 : 100}
                value={[effects[field]]}
                onValueChange={([value]) => {
                  if (value !== undefined) adjust(field, value);
                }}
                className="min-w-0 flex-1 [&_[data-slot=slider-thumb]]:opacity-100"
              />
              <span className="w-12 text-right text-[0.8125rem] font-medium text-text-base tabular-nums">
                {effects[field]}
                {blur ? "px" : "%"}
              </span>
            </div>
          );
        })}
      {error && (
        <p role="alert" className="text-[0.8125rem] text-negative">
          {error}
        </p>
      )}
    </section>
  );
}
