import {
  CalendarDays,
  CirclePlay,
  Headphones,
  Music2,
  ChartNoAxesColumn,
  Timer,
  Flame,
  MicVocal,
} from "lucide-react";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { useMonthlyListening } from "../hooks/use-monthly-listening";
import type { calendarDays, summarizeMonth } from "../utils/history-calendar";
import { listeningDuration, longestStreak } from "../utils/monthly-listening";
import { DailyPlayChart } from "./DailyPlayChart";
import { HourlyPlayChart } from "./HourlyPlayChart";

const panel = "min-w-0 rounded-[var(--radius-surface)] bg-bg-interactive/45 p-4";
interface MonthlyHistorySummaryProps {
  month: number;
  stats: ReturnType<typeof summarizeMonth>;
  days: ReturnType<typeof calendarDays>;
}

export default function MonthlyHistorySummary({ month, stats, days }: MonthlyHistorySummaryProps) {
  const data = useMonthlyListening(month);
  if (!data)
    return (
      <div className="h-28 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive/45" />
    );
  if (!stats.plays)
    return <p className="empty-state min-h-full text-sm text-text-muted">本月暂无播放记录</p>;
  const metrics = [
    {
      label: "播放次数",
      value: stats.plays + " 次",
      icon: CirclePlay,
    },
    {
      label: "听歌时长",
      value: data.timed ? listeningDuration(data.seconds) : "暂无记录",
      icon: Headphones,
    },
    {
      label: "听歌天数",
      value: stats.activeDays + " 天",
      icon: CalendarDays,
    },
    {
      label: "不同歌曲",
      value: data.unique + " 首",
      icon: Music2,
    },
    { label: "听歌日均播放", value: stats.average + " 次", icon: ChartNoAxesColumn },
    { label: "已计时播放", value: data.timed + " 次", icon: Timer },
    { label: "最长连续听歌", value: longestStreak(days) + " 天", icon: Flame },
    { label: "艺术家数量", value: data.artistCount + " 位", icon: MicVocal },
  ];
  return (
    <div className="space-y-3 pb-2 pr-1">
      <dl className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className={panel}>
            <dt className="flex items-center gap-2 text-sm text-text-secondary">
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </dt>
            <dd className="mt-2 text-xl font-bold text-text-bright tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
        <section className={panel}>
          <DailyPlayChart days={days} />
        </section>
        <section className={panel}>
          <HourlyPlayChart hours={data.hours} />
        </section>
        <section className={panel}>
          <h3 className="mb-3 text-sm font-bold text-text-bright">常听歌曲</h3>
          <ol className="space-y-3">
            {data.popular.map(({ id, count, track }, index) => (
              <li key={id} className="flex items-center gap-3">
                <span className="w-4 text-center text-xs text-text-muted tabular-nums">
                  {index + 1}
                </span>
                <TrackCover
                  trackId={id}
                  remoteCoverUrl={track?.coverUrl}
                  alt=""
                  className="size-9 rounded-[var(--radius-media)]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{track?.title ?? "歌曲已移除"}</p>
                  <p className="truncate text-xs text-text-muted">{track?.artists.join(" / ")}</p>
                </div>
                <span className="text-xs text-text-secondary tabular-nums">{count} 次</span>
              </li>
            ))}
          </ol>
        </section>
        <section className={panel}>
          <h3 className="mb-3 text-sm font-bold text-text-bright">常听艺术家</h3>
          <ol className="space-y-3">
            {data.favorites.map(({ name, count }) => (
              <li key={name} className="flex h-9 flex-col justify-center gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">{name}</span>
                  <span className="shrink-0 text-xs text-text-secondary tabular-nums">
                    {count} 次
                  </span>
                </div>
                <div
                  className="h-1 overflow-hidden rounded-full bg-bg-card-elevated"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: (count / (data.favorites[0]?.count ?? 1)) * 100 + "%" }}
                  />
                </div>
              </li>
            ))}
          </ol>
          {!data.favorites.length && (
            <p className="text-center text-sm text-text-muted">暂无艺术家信息</p>
          )}
        </section>
      </div>
    </div>
  );
}
