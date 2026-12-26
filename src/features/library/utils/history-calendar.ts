export function monthStart(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1).getTime();
}

export function nextDay(start: number) {
  const date = new Date(start);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}

export function calendarDays(month: number, timestamps: number[]) {
  const counts = new Map<number, number>();
  for (const timestamp of timestamps) {
    const day = new Date(timestamp).getDate();
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const end = monthStart(new Date(month), 1);
  const days = [];
  for (let start = month; start < end; start = nextDay(start)) {
    const date = new Date(start);
    const day = date.getDate();
    days.push({ start, day, column: ((date.getDay() + 6) % 7) + 1, count: counts.get(day) ?? 0 });
  }
  return days;
}

export function summarizeMonth(days: ReturnType<typeof calendarDays>) {
  const active = days.filter((day) => day.count > 0);
  const plays = active.reduce((sum, day) => sum + day.count, 0);
  return {
    plays,
    activeDays: active.length,
    average: active.length ? Number((plays / active.length).toFixed(1)) : 0,
  };
}

export function historyMonths(month: number, today: number, earliest: number) {
  const current = new Date(month);
  const now = new Date(today);
  const year = current.getFullYear();
  const first = Math.min(year, new Date(earliest).getFullYear(), now.getFullYear() - 1);
  const lastMonth = year === now.getFullYear() ? now.getMonth() : 11;
  return {
    years: Array.from(
      { length: now.getFullYear() - first + 1 },
      (_, index) => now.getFullYear() - index,
    ),
    months: Array.from({ length: lastMonth + 1 }, (_, index) => index),
    changeYear: (next: number) =>
      Math.min(new Date(next, current.getMonth(), 1).getTime(), monthStart(now)),
  };
}
