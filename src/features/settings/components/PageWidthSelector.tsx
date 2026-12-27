import { Button } from "@/components/ui/Button";
import { PAGE_WIDTHS, usePageWidth } from "../hooks/use-page-width";
import { cn } from "@/lib/utils";

export function PageWidthSelector() {
  const { mode, setMode } = usePageWidth();
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">页面宽度</h2>
      <div
        role="group"
        aria-label="页面宽度"
        className="inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-bg-interactive p-1"
      >
        {PAGE_WIDTHS.map(({ value, label }) => (
          <Button
            key={value}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              "px-3.5 py-1.5 text-[0.8125rem] transition-colors",
              mode === value
                ? "bg-brand text-on-brand hover:bg-brand"
                : "bg-transparent font-medium text-text-muted hover:bg-bg-card-elevated hover:text-text-base",
            )}
          >
            {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
