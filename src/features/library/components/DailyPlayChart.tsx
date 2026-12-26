import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { calendarDays } from "../utils/history-calendar";

export function DailyPlayChart({ days }: { days: ReturnType<typeof calendarDays> }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-bold text-text-bright">每日播放</h3>
      <div className="h-36 w-full text-xs tabular-nums">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={days}
            accessibilityLayer
            aria-label="每日播放次数"
            margin={{ top: 6, right: 8, bottom: 0, left: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--color-border-dark)"
              strokeOpacity={0.35}
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--color-text-muted)" }}
              height={26}
              tickMargin={8}
              minTickGap={14}
            />
            <YAxis
              width={28}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--color-text-muted)" }}
              allowDecimals={false}
              tickCount={4}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "none", fill: "var(--color-brand)", fillOpacity: 0.09, rx: 4 }}
              content={({ active, label, payload }) =>
                active && payload?.length ? (
                  <div className="rounded-[var(--radius-overlay)] bg-bg-overlay px-3 py-2 text-xs text-text-base shadow-[var(--shadow-medium)]">
                    {label} 日 · 播放 {payload[0]?.value} 次
                  </div>
                ) : null
              }
            />
            <Bar
              dataKey="count"
              name="播放次数"
              fill="var(--color-brand)"
              activeBar={{
                fill: "color-mix(in srgb, var(--color-brand) 80%, var(--color-text-bright))",
                stroke: "none",
              }}
              maxBarSize={18}
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
