import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useTheme } from "@/features/settings/hooks/use-theme";

export function Toaster({ ...props }: ToasterProps) {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme}
      position="top-center"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="h-4 w-4 text-positive" />,
        info: <InfoIcon className="h-4 w-4 text-announcement" />,
        warning: <TriangleAlertIcon className="h-4 w-4 text-warning" />,
        error: <OctagonXIcon className="h-4 w-4 text-negative" />,
        loading: <Loader2Icon className="h-4 w-4 animate-spin text-text-muted" />,
      }}
      style={
        {
          "--normal-bg": "var(--color-bg-card-elevated)",
          "--normal-text": "var(--color-text-base)",
          "--normal-border": "var(--color-border-dark)",
          "--border-radius": "var(--radius-overlay)",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "group toast !rounded-[var(--radius-overlay)] !border !border-border-dark/60 !bg-bg-card-elevated !font-[family-name:var(--font-sans)] !text-text-base !shadow-[var(--shadow-heavy)]",
          title: "!text-[0.8125rem] !font-semibold !text-text-base",
          description: "!text-[0.75rem] !text-text-muted",
        },
      }}
      {...props}
    />
  );
}
