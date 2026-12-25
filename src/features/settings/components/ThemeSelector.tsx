import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemePreference } from "@/features/settings/hooks/use-theme";
import { cn } from "@/lib/utils";

export interface ThemeSelectorProps {
  preference: ThemePreference;
  onChange: (next: ThemePreference) => void;
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof Moon;
}> = [
  { value: "dark", label: "深色", icon: Moon },
  { value: "light", label: "浅色", icon: Sun },
  { value: "system", label: "跟随系统", icon: Monitor },
];

export function ThemeSelector({ preference, onChange }: ThemeSelectorProps) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">主题外观</h2>

      <div
        role="radiogroup"
        aria-label="主题模式"
        className="inline-flex items-center rounded-[var(--radius-control)] bg-bg-interactive p-1"
      >
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = preference === value;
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
