import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { hourlyPlays } from "../utils/history-summary";

function hourLabel(hour: number) {
  return String(hour).padStart(2, "0") + ":00";
}

export function HourlyPlayChart({ hours }: ReturnType<typeof hourlyPlays>) {
  const gradient = useId();
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-bold text-text-bright">每小时播放</h3>
      <div data-slot="chart" className="h-36 w-full min-w-0 text-xs tabular-nums">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={hours}
            accessibilityLayer
            aria-label="按开始时间统计的每小时播放次数"
            margin={{ top: 6, right: 12, bottom: 0, left: 0 }}
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-brand)" stopOpacity={0.3} />
                <stop offset="100%" stopColor="var(--color-brand)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--color-border-dark)"
              strokeOpacity={0.35}
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="hour"
              ticks={[0, 6, 12, 18, 23]}
              tickFormatter={hourLabel}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={{ fill: "var(--color-text-muted)" }}
              height={26}
            />
            <YAxis
              allowDecimals={false}
              width={25}
              tickCount={3}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--color-text-muted)" }}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--color-text-muted)", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as (typeof hours)[number] | undefined;
                if (!active || !point) return null;
                return (
                  <div className="space-y-1 rounded-[var(--radius-overlay)] bg-bg-overlay px-3 py-2 text-xs shadow-[var(--shadow-medium)]">
                    <p className="text-text-secondary">
                      {hourLabel(point.hour)} – {hourLabel(point.hour + 1)}
                    </p>
                    <p className="flex items-center gap-2 font-medium text-text-bright">
                      <span className="size-2 rounded-full bg-brand" />
                      播放 {point.plays} 次
                    </p>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="plays"
              name="播放次数"
              stroke="var(--color-brand)"
              strokeWidth={2}
              fill={`url(#${gradient})`}
              fillOpacity={1}
              isAnimationActive={false}
              activeDot={{ r: 4, stroke: "var(--color-bg-surface)" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
