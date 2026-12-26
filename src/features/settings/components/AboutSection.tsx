import { Bug, Code2, Disc3, ExternalLink, Tag, User } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  APP_PROJECT_LINKS,
  APP_TAGLINE,
  type AppInfo,
  type ProjectLinkItem,
} from "@/features/settings/utils/app-info";

export interface AboutSectionProps {
  appInfo: AppInfo;
  onOpenLink: (url: string) => void;
}

const LINK_ICONS: Record<ProjectLinkItem["id"], typeof Code2> = {
  author: User,
  repository: Code2,
  releases: Tag,
  issues: Bug,
};

export function AboutSection({ appInfo, onOpenLink }: AboutSectionProps) {
  return (
    <div className="divide-y divide-border-dark/40">
      <section className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand shadow-[var(--shadow-medium)]">
            <Disc3 className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-[family-name:var(--font-title)] text-[1.25rem] font-bold tracking-tight text-text-bright">
                {appInfo.name}
              </h2>
              <span className="rounded-[var(--radius-control)] bg-bg-interactive px-2.5 py-0.5 text-[0.75rem] font-bold text-text-secondary">
                v{appInfo.version}
              </span>
            </div>
            <p className="text-[0.875rem] text-text-muted">{APP_TAGLINE}</p>
          </div>
        </div>
      </section>

      <section className="space-y-3 py-5">
        <h2 className="text-[0.9375rem] font-bold text-text-base">开源项目</h2>

        <div className="space-y-1">
          {APP_PROJECT_LINKS.map((item) => {
            const Icon = LINK_ICONS[item.id];
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-4 py-2 transition-colors hover:bg-bg-interactive/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-[0.875rem] font-medium text-text-base">
                      {item.label}
                    </p>
                    <p className="truncate text-[0.75rem] text-text-muted">{item.description}</p>
                  </div>
                </div>

                <Button
                  variant="darkPill"
                  aria-label={`打开${item.label}`}
                  onClick={() => onOpenLink(item.url)}
                  className="shrink-0 px-3.5 py-1.5 text-[0.8125rem]"
                >
                  <span>打开</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-1 py-5">
        <h2 className="text-[0.9375rem] font-bold text-text-base">声明</h2>
        <p className="text-[0.8125rem] leading-relaxed text-text-muted">
          本项目仅供学习与个人音乐管理使用，在线音源及相关元数据版权归原平台与版权方所有。
        </p>
      </section>
    </div>
  );
}
