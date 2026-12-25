import { AppWindow, EyeOff, PanelTop } from "lucide-react";
import type { TitleBarMode } from "@/features/settings/hooks/use-titlebar";
import { cn } from "@/lib/utils";

export interface TitleBarSelectorProps {
  mode: TitleBarMode;
  onChange: (next: TitleBarMode) => void;
}

const TITLEBAR_OPTIONS: Array<{
  value: TitleBarMode;
  label: string;
  icon: typeof AppWindow;
}> = [
  { value: "native", label: "原生标题栏", icon: AppWindow },
  { value: "custom", label: "内置标题栏", icon: PanelTop },
  { value: "hidden", label: "隐藏标题栏", icon: EyeOff },
];

export function TitleBarSelector({ mode, onChange }: TitleBarSelectorProps) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">标题栏</h2>

      <div
        role="radiogroup"
        aria-label="标题栏模式"
        className="inline-flex items-center rounded-[var(--radius-control)] bg-bg-interactive p-1"
      >
        {TITLEBAR_OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = mode === value;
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
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
