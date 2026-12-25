import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-9 w-full min-w-0 rounded-[var(--radius-control)] bg-bg-surface px-3.5 py-1.5 text-[0.875rem] text-text-base shadow-[var(--shadow-inset-border)] transition-colors outline-none placeholder:text-text-muted focus-visible:ring-1 focus-visible:ring-text-base disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
