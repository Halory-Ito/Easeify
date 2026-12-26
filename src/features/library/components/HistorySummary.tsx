import { CirclePlay, Headphones, Music2 } from "lucide-react";
import { useHistorySummary } from "../hooks/use-playback-history";
import { HourlyPlayChart } from "./HourlyPlayChart";

const card = "rounded-[var(--radius-surface)] bg-bg-interactive/45 p-4";
const label = "flex items-center gap-2 text-sm text-text-secondary";
const value = "mt-2 text-2xl font-bold text-text-bright tabular-nums";

export default function HistorySummary({ day }: { day: number }) {
  const summary = useHistorySummary(day);
  if (!summary)
    return (
      <div className="h-48 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive/45" />
    );
  return (
    <section aria-label="当日播放统计" className="min-w-0 space-y-3 @2xl:overflow-y-auto">
      <dl className="grid grid-cols-2 gap-3">
        <div className={card}>
          <dt className={label}>
            <CirclePlay className="size-4 shrink-0" />
            播放次数
          </dt>
          <dd className={value}>{summary.plays}</dd>
        </div>
        <div className={card}>
          <dt className={label}>
            <Music2 className="size-4 shrink-0" />
            不同歌曲
          </dt>
          <dd className={value}>{summary.unique}</dd>
        </div>
        <div className={"col-span-2 " + card}>
          <dt className={label}>
            <Headphones className="size-4" />
            听歌时长
          </dt>
          {summary.timed > 0 ? (
            <dd className={value}>
              {Math.floor(summary.seconds / 60)}{" "}
              <span className="mr-2 text-sm font-normal text-text-secondary">分</span>
              {summary.seconds % 60}{" "}
              <span className="text-sm font-normal text-text-secondary">秒</span>
            </dd>
          ) : (
            <dd className="mt-2 text-sm text-text-muted">当天未记录时长</dd>
          )}
        </div>
      </dl>
      <div className={card}>
        <HourlyPlayChart hours={summary.hours} />
      </div>
    </section>
  );
}
