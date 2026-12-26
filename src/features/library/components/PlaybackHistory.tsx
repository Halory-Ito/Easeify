import { HistoryDatePicker } from "./HistoryDatePicker";

import { lazy, Suspense } from "react";
import { ArrowLeft, CalendarDays, ChartColumn, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { TrackCover } from "@/features/local-music/components/TrackCover";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { usePlaybackHistory } from "../hooks/use-playback-history";
import { monthStart } from "../utils/history-calendar";
import { cn, formatDuration } from "@/lib/utils";

const loadMonthlySummary = () => import("./MonthlyHistorySummary");
const MonthlyHistorySummary = lazy(loadMonthlySummary);
const HistorySummary = lazy(() => import("./HistorySummary"));

const weekdays = ["一", "二", "三", "四", "五", "六", "日"];

export function PlaybackHistory() {
  const {
    month,
    days,
    earliest,
    stats,
    selected,
    page,
    navigate,
    choose,
    prefetch,
    cancelPrefetch,
    loadMore,
  } = usePlaybackHistory();
  const current = new Date(month);
  const today = new Date().setHours(0, 0, 0, 0);
  const thisMonth = monthStart(new Date(today));
  const heading = "font-[family-name:var(--font-title)] text-lg font-bold text-text-bright";
  const nav = "size-9 rounded-[var(--radius-control)] bg-bg-interactive hover:bg-bg-card-elevated";
  if (selected !== null)
    return (
      <section key={selected} className="@container flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex items-center gap-3">
          <Button onClick={() => choose(null)}>
            <ArrowLeft className="size-4" />
            返回日历
          </Button>
          <h2 className={heading}>
            {new Date(selected).toLocaleDateString("zh-CN", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </h2>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto @2xl:grid-cols-[minmax(0,36fr)_minmax(0,64fr)] @2xl:grid-rows-[minmax(0,1fr)] @2xl:overflow-hidden">
          <Suspense
            fallback={
              <div className="h-48 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive" />
            }
          >
            <HistorySummary day={selected} />
          </Suspense>
          <div
            role="region"
            aria-label="当日播放列表"
            className="min-w-0 space-y-1 pr-1 @2xl:overflow-y-auto"
          >
            {!page && (
              <div className="h-14 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
            )}
            {page?.rows.length === 0 && (
              <p className="empty-state min-h-full text-sm text-text-muted">当天暂无播放记录</p>
            )}
            {page?.rows.map(({ entry, track }) => (
              <Button
                key={entry.id}
                className="w-full justify-start gap-3 bg-transparent px-3 text-left font-normal hover:bg-bg-interactive"
                onClick={() => audioEngine.replay(track)}
              >
                <TrackCover
                  trackId={track.id}
                  remoteCoverUrl={track.coverUrl}
                  alt=""
                  className="size-10 rounded-[var(--radius-media)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{track.title}</span>
                  <span className="block truncate text-xs text-text-muted">
                    {track.artists.join(" / ")}
                  </span>
                </span>
                {entry.listenedSec !== undefined && (
                  <span className="hidden text-xs text-text-secondary tabular-nums sm:block">
                    已听 {formatDuration(entry.listenedSec)}
                  </span>
                )}
                <time className="text-xs text-text-muted">
                  {new Date(entry.playedAt).toLocaleString("zh-CN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </Button>
            ))}

            {page?.more && (
              <Button className="mx-auto flex" onClick={loadMore}>
                加载更多
              </Button>
            )}
          </div>
        </div>
      </section>
    );

  return (
    <Tabs
      defaultValue="calendar"
      onValueChange={() => choose(null)}
      className="@container min-h-0 flex-1 gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <HistoryDatePicker month={month} today={today} earliest={earliest} navigate={navigate} />
        <TabsList aria-label="播放历史视图">
          <TabsTrigger value="calendar">
            <CalendarDays className="size-4" aria-hidden="true" />
            日历
          </TabsTrigger>
          <TabsTrigger
            value="statistics"
            onMouseEnter={() => void loadMonthlySummary().catch(() => undefined)}
          >
            <ChartColumn className="size-4" aria-hidden="true" />
            月度统计
          </TabsTrigger>
        </TabsList>
        <div className="flex items-center gap-2">
          <Button
            variant="icon"
            aria-label="上个月"
            className={nav}
            onClick={() => navigate(monthStart(current, -1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button onClick={() => navigate(thisMonth)}>本月</Button>
          <Button
            variant="icon"
            aria-label="下个月"
            className={nav}
            disabled={month >= thisMonth}
            onClick={() => navigate(monthStart(current, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <TabsContent value="calendar" className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-7 gap-1 text-center text-sm text-text-secondary sm:gap-2">
          {weekdays.map((label) => (
            <span key={label} className="pb-1">
              {label}
            </span>
          ))}
          {days?.map(({ day, start, count, column }) => (
            <Button
              key={start}
              style={{ gridColumnStart: column }}
              disabled={!count}
              aria-current={start === today ? "date" : undefined}
              aria-label={day + "日，播放" + count + "次"}
              onMouseEnter={() => {
                if (count) prefetch(start);
              }}
              onMouseLeave={cancelPrefetch}
              onFocus={() => prefetch(start)}
              onBlur={cancelPrefetch}
              onPointerDown={() => prefetch(start, true)}
              onClick={() => choose(start)}
              className={cn(
                "h-16 min-w-0 flex-col gap-1 px-0 py-1 tabular-nums focus-visible:-outline-offset-2",
                count
                  ? "bg-bg-interactive/80 text-text-bright hover:bg-bg-card-elevated"
                  : "bg-bg-surface/40 font-normal text-text-muted disabled:cursor-default disabled:opacity-80 disabled:hover:bg-bg-surface/40",
                start === today &&
                  "bg-brand/15 text-brand hover:bg-brand/20 disabled:hover:bg-brand/15",
              )}
            >
              <span>{day}</span>
              {count > 0 && (
                <span className="max-w-full truncate text-xs font-medium text-brand">
                  {count} 次
                </span>
              )}
            </Button>
          ))}
        </div>
        {!days && (
          <div className="mt-2 h-48 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive" />
        )}
      </TabsContent>
      <TabsContent value="statistics" className="min-h-0 flex-1 overflow-y-auto">
        {stats && days ? (
          <Suspense
            fallback={
              <div className="h-24 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive/45" />
            }
          >
            <MonthlyHistorySummary key={month} month={month} stats={stats} days={days} />
          </Suspense>
        ) : (
          <div className="h-24 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive/45" />
        )}
      </TabsContent>
    </Tabs>
  );
}
