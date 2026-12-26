import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Button } from "@/components/ui/Button";
import { useScrapeFailures } from "../hooks/use-scrape-actions";
import { TrackMatchDialog } from "./TrackMatchDialog";

export function ScrapeFailures() {
  const { failures, retry, target, setTarget, match, dismiss } = useScrapeFailures();
  return (
    <>
      {failures.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-[family-name:var(--font-title)] text-base font-bold">
            刮削失败（{failures.length}）
          </h3>
          <div className="max-h-[300px] space-y-2 overflow-y-auto">
            {failures.map((item) => (
              <div
                key={item.key}
                className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-bg-interactive px-4 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    {{ artist: "艺术家", track: "歌曲", album: "专辑" }[item.kind]} · {item.name}{" "}
                    {item.artist}
                  </p>
                  <p className="text-xs text-text-muted">
                    {item.reason} · {item.attempts} 次 ·{" "}
                    {new Date(item.updatedAt).toLocaleString("zh-CN")}
                  </p>
                </div>
                {item.kind === "track" && (
                  <Button disabled={retry.isPending} onClick={() => void match(item)}>
                    手动匹配
                  </Button>
                )}
                <Button disabled={retry.isPending} onClick={() => retry.mutate(item)}>
                  {retry.isPending && retry.variables.key === item.key ? (
                    <LoadingIndicator label="重试中" />
                  ) : (
                    "重试"
                  )}
                </Button>
                <Button disabled={retry.isPending} onClick={() => void dismiss(item.key)}>
                  忽略
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}
      {target && <TrackMatchDialog track={target} onClose={() => setTarget(null)} />}
    </>
  );
}
