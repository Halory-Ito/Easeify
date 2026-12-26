import { expect, it } from "vite-plus/test";
import {
  calendarDays,
  monthStart,
  nextDay,
  summarizeMonth,
  historyMonths,
} from "@/features/library/utils/history-calendar";

it("places February in a Monday-first leap-year calendar", () => {
  const days = calendarDays(monthStart(new Date(2024, 1, 19)), []);
  expect(days).toHaveLength(29);
  expect(days[0]).toMatchObject({ day: 1, column: 4, count: 0 });
  expect(days[3]?.column).toBe(7);
  expect(days[4]?.column).toBe(1);
});

it("counts repeated plays by local day without truncating at 100", () => {
  const start = new Date(2026, 11, 1).getTime();
  const midnight = nextDay(start);
  const days = calendarDays(start, [...Array<number>(101).fill(start), midnight - 1, midnight]);
  expect(days[0]?.count).toBe(102);
  expect(days[1]?.count).toBe(1);
  expect(days[2]?.count).toBe(0);
});

it("uses the next local midnight and crosses year boundaries", () => {
  const last = new Date(2026, 11, 31);
  const next = new Date(2027, 0, 1).getTime();
  expect(nextDay(last.getTime())).toBe(next);
  expect(monthStart(last, 1)).toBe(next);
  expect(monthStart(new Date(next), -1)).toBe(monthStart(last));
});

it("summarizes active days", () => {
  const start = new Date(2026, 11, 1).getTime();
  const second = nextDay(start);
  const stats = summarizeMonth(
    calendarDays(start, [start, start, second, second, nextDay(second)]),
  );
  expect(stats).toMatchObject({
    plays: 5,
    activeDays: 3,
    average: 1.7,
  });
});

it("has a defined average for empty months", () => {
  expect(summarizeMonth(calendarDays(new Date(2026, 1, 1).getTime(), []))).toEqual({
    plays: 0,
    activeDays: 0,
    average: 0,
  });
});

it("offers all recorded years and prevents jumping past the current month", () => {
  const today = new Date(2026, 2, 15).getTime();
  const earliest = new Date(2023, 5, 1).getTime();
  const picker = historyMonths(new Date(2025, 11, 1).getTime(), today, earliest);
  expect(picker.years).toEqual([2026, 2025, 2024, 2023]);
  expect(picker.months).toHaveLength(12);
  expect(picker.changeYear(2026)).toBe(new Date(2026, 2, 1).getTime());
  expect(historyMonths(monthStart(new Date(today)), today, earliest).months).toEqual([0, 1, 2]);
});
