import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "brandPill"
  | "darkPill"
  | "outlinedPill"
  | "lightPill"
  | "circularPlay"
  | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  brandPill:
    "rounded-[var(--radius-control)] bg-brand px-6 py-2.5 text-[0.875rem] font-bold uppercase tracking-[1.4px] text-on-brand transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:opacity-50",
  darkPill:
    "rounded-[var(--radius-control)] bg-bg-interactive px-4 py-2 text-[0.875rem] font-bold text-text-base transition-colors hover:bg-bg-card-elevated disabled:opacity-50",
  outlinedPill:
    "rounded-[var(--radius-control)] border border-border-light bg-transparent px-4 py-1.5 text-[0.875rem] font-bold uppercase tracking-[1.4px] text-text-base transition-colors hover:border-text-base disabled:opacity-50",
  lightPill:
    "rounded-[var(--radius-control)] bg-bg-light px-6 py-2 text-[0.875rem] font-bold text-bg-surface transition-transform hover:scale-[1.03] disabled:opacity-50",
  circularPlay:
    "flex h-11 w-11 items-center justify-center rounded-full bg-brand text-on-brand shadow-[var(--shadow-medium)] transition-transform hover:scale-105 active:scale-95 disabled:opacity-50",
  icon: "flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] text-text-muted transition-colors hover:bg-bg-interactive hover:text-text-base disabled:opacity-40",
};

export function Button({
  variant = "darkPill",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-base",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
