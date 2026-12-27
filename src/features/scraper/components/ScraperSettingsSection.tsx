import { Check, CircleQuestionMark, KeyRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  getActiveNeteaseCookie,
  type ScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import { AVAILABLE_SCRAPER_PROVIDERS } from "@/lib/scraper/client";
import type { ScraperProviderId } from "@/lib/scraper/types";
import { ScrapeFailures } from "./ScrapeFailures";

export interface ScraperSettingsSectionProps {
  settings: ScraperSettings;
  onChangeProvider: (provider: ScraperProviderId) => void;
  onSaveNeteaseCookie: (cookie: string) => void;
  onToggleNeteaseCookie: (enabled: boolean) => void;
  onToggleReporting: (enabled: boolean) => void;
  onToggleAutoScrape: (enabled: boolean) => void;
}

export function ScraperSettingsSection({
  settings,
  onChangeProvider,
  onSaveNeteaseCookie,
  onToggleNeteaseCookie,
  onToggleReporting,
  onToggleAutoScrape,
}: ScraperSettingsSectionProps) {
  const [cookieOpen, setCookieOpen] = useState(false);
  const [cookieDraft, setCookieDraft] = useState(settings.neteaseCookie);
  const hasSavedCookie = Boolean(settings.neteaseCookie.trim());
  const hasActiveCookie = Boolean(getActiveNeteaseCookie(settings));

  useEffect(() => {
    setCookieDraft(settings.neteaseCookie);
  }, [settings.neteaseCookie]);

  const handleSaveCookie = () => {
    onSaveNeteaseCookie(cookieDraft);
    setCookieOpen(false);
    toast.success(cookieDraft.trim() ? "已保存刮削 Cookie" : "已清除刮削 Cookie");
  };

  return (
    <section className="space-y-3 py-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[0.9375rem] font-bold text-text-base">元信息刮削</h2>

        <div className="flex items-center gap-2">
          <Select
            value={settings.provider}
            onValueChange={(value) => onChangeProvider(value as ScraperProviderId)}
          >
            <SelectTrigger
              aria-label="选择元信息刮削源"
              className="w-[160px] rounded-[var(--radius-control)] bg-bg-interactive px-4 text-[0.8125rem] font-medium shadow-none hover:bg-bg-card-elevated"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AVAILABLE_SCRAPER_PROVIDERS.map((provider) => (
                <SelectItem key={provider.id} value={provider.id}>
                  {provider.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="配置可选 Cookie"
                  onClick={() => setCookieOpen((prev) => !prev)}
                  className={
                    hasActiveCookie
                      ? "h-9 w-9 bg-bg-interactive text-brand hover:bg-bg-card-elevated"
                      : "h-9 w-9 bg-bg-interactive text-text-muted hover:bg-bg-card-elevated hover:text-text-base"
                  }
                >
                  <KeyRound className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {hasActiveCookie
                  ? "已启用 Cookie（点击修改）"
                  : hasSavedCookie
                    ? "已保存 Cookie，当前未启用（点击修改）"
                    : "配置可选 Cookie"}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <ScrapeFailures />
        </div>
      </div>

      {cookieOpen ? (
        <div className="flex items-center gap-2">
          <Input
            type="password"
            value={cookieDraft}
            onChange={(event) => setCookieDraft(event.target.value)}
            placeholder="可选：粘贴网易云 MUSIC_U Cookie 以降低接口频控"
            className="flex-1 rounded-[var(--radius-control)] px-4 text-[0.8125rem]"
          />
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="保存 Cookie"
                  onClick={handleSaveCookie}
                  className="h-9 w-9 bg-brand text-on-brand hover:opacity-90"
                >
                  <Check className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>保存</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="取消"
                  onClick={() => {
                    setCookieDraft(settings.neteaseCookie);
                    setCookieOpen(false);
                  }}
                  className="h-9 w-9 bg-bg-interactive text-text-muted hover:text-text-base"
                >
                  <X className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>取消</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-4 pt-1">
        <Label
          htmlFor="netease-cookie-enabled-switch"
          className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
        >
          启用 Cookie
        </Label>

        <Switch
          id="netease-cookie-enabled-switch"
          disabled={!hasSavedCookie}
          checked={hasActiveCookie}
          onCheckedChange={onToggleNeteaseCookie}
          aria-label="启用网易云 Cookie"
        />
      </div>

      <div className="flex items-center justify-between gap-4 pt-1">
        <Label
          htmlFor="auto-scrape-switch"
          className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
        >
          自动刮削
        </Label>

        <Switch
          id="auto-scrape-switch"
          checked={settings.autoScrape}
          onCheckedChange={onToggleAutoScrape}
          aria-label="扫描新增曲目时自动刮削"
        />
      </div>
      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-1">
          <Label
            htmlFor="listening-report"
            className="cursor-pointer text-[0.875rem] font-medium text-text-secondary"
          >
            同步听歌记录到网易云
          </Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="icon" aria-label="听歌记录同步说明" className="size-6">
                  <CircleQuestionMark aria-hidden="true" className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
                将听歌记录上传到网易云，在记录听歌排名、年度报告等场景有用
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <Switch
          id="listening-report"
          disabled={!hasActiveCookie}
          checked={hasActiveCookie && settings.reportListening}
          onCheckedChange={onToggleReporting}
        />
      </div>
    </section>
  );
}
