import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useScrapeFailures } from "../hooks/use-scrape-actions";
import { TrackMatchDialog } from "./TrackMatchDialog";

const KIND_LABELS = {
  artist: "艺术家",
  track: "歌曲",
  album: "专辑",
} as const;

export function ScrapeFailures() {
  const [open, setOpen] = useState(false);
  const { failures, retry, target, setTarget, match, dismiss, dismissAll } = useScrapeFailures();
  const count = failures.length;

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="icon"
              aria-label={count > 0 ? `查看刮削失败记录（${count} 项）` : "查看刮削失败记录"}
              onClick={() => setOpen(true)}
              className={cn(
                "relative h-9 w-9 bg-bg-interactive hover:bg-bg-card-elevated",
                count > 0 ? "text-negative" : "text-text-muted hover:text-text-base",
              )}
            >
              <CircleAlert className="h-4 w-4" />
              {count > 0 ? (
                <span className="pointer-events-none absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-negative px-1 text-[0.625rem] font-bold leading-none text-on-negative tabular-nums">
                  {count > 99 ? "99+" : count}
                </span>
              ) : null}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {count > 0 ? `刮削失败记录（${count}）` : "刮削失败记录（暂无失败）"}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="max-w-[560px]">
          <DialogHeader>
            <DialogTitle>刮削失败{count > 0 ? `（${count}）` : ""}</DialogTitle>
          </DialogHeader>

          {count === 0 ? (
            <div className="rounded-[var(--radius-surface)] bg-bg-interactive/50 py-10 text-center text-[0.8125rem] text-text-muted">
              暂无刮削失败记录
            </div>
          ) : (
            <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {failures.map((item) => {
                const isRetrying = retry.isPending && retry.variables?.key === item.key;
                return (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/60 px-3.5 py-2.5 text-[0.8125rem]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-text-base">
                        {KIND_LABELS[item.kind]} · {item.name}
                        {item.artist ? ` · ${item.artist}` : ""}
                      </p>
                      <p className="mt-0.5 text-[0.75rem] text-text-muted tabular-nums">
                        {item.reason} · {item.attempts} 次 ·{" "}
                        {new Date(item.updatedAt).toLocaleString("zh-CN")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.kind === "track" ? (
                        <Button
                          variant="darkPill"
                          disabled={retry.isPending}
                          onClick={() => void match(item)}
                          className="h-auto px-3 py-1 text-[0.75rem]"
                        >
                          手动匹配
                        </Button>
                      ) : null}
                      <Button
                        variant="darkPill"
                        disabled={retry.isPending}
                        onClick={() => retry.mutate(item)}
                        className="h-auto px-3 py-1 text-[0.75rem]"
                      >
                        {isRetrying ? <LoadingIndicator label="重试中" /> : "重试"}
                      </Button>
                      <Button
                        variant="darkPill"
                        disabled={retry.isPending}
                        onClick={() => void dismiss(item.key)}
                        className="h-auto px-3 py-1 text-[0.75rem]"
                      >
                        忽略
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <DialogFooter>
            {count > 0 ? (
              <Button
                variant="darkPill"
                disabled={retry.isPending}
                onClick={() => void dismissAll()}
                className="px-4 py-2 text-[0.8125rem] text-negative hover:text-negative"
              >
                全部忽略
              </Button>
            ) : null}
            <Button
              variant="darkPill"
              onClick={() => setOpen(false)}
              className="px-5 py-2 text-[0.8125rem]"
            >
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {target ? <TrackMatchDialog track={target} onClose={() => setTarget(null)} /> : null}
    </>
  );
}
