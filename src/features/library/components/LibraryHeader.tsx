import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Music2, ListMusic, MicVocal, Disc3, CalendarDays } from "lucide-react";
const libraryTabs = [
  { to: "/library/tracks", label: "音乐", icon: Music2 },
  { to: "/library/playlists", label: "歌单", icon: ListMusic },
  { to: "/library/artists", label: "艺术家", icon: MicVocal },
  { to: "/library/albums", label: "专辑", icon: Disc3 },
  { to: "/library/history", label: "播放历史", icon: CalendarDays },
] as const;
export function LibraryHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex shrink-0 flex-wrap items-end justify-between gap-4">
      <div className="space-y-3">
        <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
          我的音乐库
        </h1>

        <nav aria-label="音乐库分类" className="flex flex-wrap items-center gap-2">
          {libraryTabs.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 py-1.5 text-sm font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-base"
              activeProps={{ className: "bg-brand text-on-brand" }}
              inactiveProps={{
                className: "bg-bg-interactive text-text-base hover:bg-bg-card-elevated",
              }}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </header>
  );
}
