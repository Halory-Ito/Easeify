import type { RadiusPreset } from "@/features/settings/hooks/use-radius";
import { cn } from "@/lib/utils";

export interface RadiusSelectorProps {
  preset: RadiusPreset;
  onChange: (next: RadiusPreset) => void;
}

const RADIUS_OPTIONS: Array<{
  value: RadiusPreset;
  label: string;
  previewClass: string;
}> = [
  { value: "none", label: "直角", previewClass: "rounded-none" },
  { value: "sm", label: "微圆", previewClass: "rounded-[3px]" },
  { value: "md", label: "适中", previewClass: "rounded-[5px]" },
  { value: "pill", label: "胶囊", previewClass: "rounded-full" },
];

export function RadiusSelector({ preset, onChange }: RadiusSelectorProps) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">圆角风格</h2>

      <div
        role="radiogroup"
        aria-label="圆角风格"
        className="inline-flex items-center rounded-[var(--radius-control)] bg-bg-interactive p-1"
      >
        {RADIUS_OPTIONS.map(({ value, label, previewClass }) => {
          const active = preset === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(value)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] px-3.5 py-1.5 text-[0.8125rem] transition-colors",
                active
                  ? "bg-brand font-bold text-on-brand"
                  : "font-medium text-text-muted hover:text-text-base",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-3 w-3 border-[1.5px]",
                  previewClass,
                  active ? "border-on-brand" : "border-current opacity-70",
                )}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
