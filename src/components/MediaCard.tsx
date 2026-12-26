import type { ReactNode } from "react";

interface MediaCardProps {
  children: ReactNode;
  title: string;
  subtitle?: ReactNode;
}

export function MediaCard({ children, title, subtitle }: MediaCardProps) {
  return (
    <div className="media-card">
      <div className="media-art">{children}</div>
      <div className="media-caption">
        <p className="truncate text-sm font-bold text-text-base">{title}</p>
        {subtitle && <p className="mt-0.5 truncate text-xs text-text-muted">{subtitle}</p>}
      </div>
    </div>
  );
}
