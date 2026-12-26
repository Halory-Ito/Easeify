import { Check, Disc3 } from "lucide-react";
import { MediaCard } from "@/components/MediaCard";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { cardStyles, type CardStyle, useCardStyle } from "../hooks/use-card-style";

const styles = Object.keys(cardStyles) as CardStyle[];

export function CardStyleSelector() {
  const { style, select } = useCardStyle();
  return (
    <section className="@container py-5" aria-label="媒体卡片风格">
      <div className="grid grid-cols-1 items-center gap-5 @[480px]:grid-cols-[minmax(0,1fr)_minmax(200px,42%)]">
        <div className="space-y-4">
          <h2 className="text-[0.9375rem] font-bold text-text-base">卡片风格</h2>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="选择卡片风格">
            {styles.map((option) => (
              <Button
                key={option}
                aria-pressed={style === option}
                onClick={() => select(option)}
                className={cn(
                  "min-w-0 gap-1 px-2 py-2.5 text-[0.8125rem] font-medium",
                  style === option && "bg-brand font-bold text-on-brand hover:bg-brand",
                )}
              >
                {style === option && <Check className="size-4" aria-hidden="true" />}
                {cardStyles[option]}
              </Button>
            ))}
          </div>
        </div>
        <div
          className={cn(
            "media-preview grid min-h-64 place-items-center rounded-[var(--radius-surface)] p-4",
            style !== "glass" && "bg-linear-to-br from-brand/20 via-bg-surface/20 to-brand/5",
          )}
        >
          <div
            className={cn("w-full min-w-0", style !== "horizontal" && "max-w-40")}
            aria-label={cardStyles[style] + "卡片预览"}
            role="img"
            tabIndex={style === "cover" ? 0 : undefined}
          >
            <MediaCard title="标题" subtitle="24 首歌曲">
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-linear-to-br from-brand via-brand/60 to-bg-base shadow-[var(--shadow-medium)]">
                <div className="absolute -right-1/4 -bottom-1/4 size-full rounded-full bg-bg-base/30" />
                <Disc3
                  aria-hidden="true"
                  className="relative size-3/4 -rotate-12 text-on-brand/80"
                  strokeWidth={0.8}
                />
              </div>
            </MediaCard>
          </div>
        </div>
      </div>
    </section>
  );
}
