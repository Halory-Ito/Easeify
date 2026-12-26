import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function LoadingIndicator({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center justify-center gap-2", className)}>
      <Loader2
        aria-hidden="true"
        className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
      />
      {label}
    </span>
  );
}
