import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-[var(--radius-control)] border border-transparent p-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-brand data-[state=unchecked]:border-border-dark/60 data-[state=unchecked]:bg-bg-card-elevated",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block h-3.5 w-3.5 rounded-[var(--radius-control)] shadow-[var(--shadow-medium)] transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-on-brand data-[state=unchecked]:translate-x-0 data-[state=unchecked]:bg-text-muted",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
