import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-[68px] w-full rounded-[var(--radius-surface)] bg-bg-surface px-3 py-2 text-[0.875rem] text-text-base shadow-[var(--shadow-inset-border)] transition-colors outline-none placeholder:text-text-muted focus-visible:ring-1 focus-visible:ring-text-base disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
