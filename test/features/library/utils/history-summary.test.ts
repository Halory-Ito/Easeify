import { expect, it } from "vite-plus/test";
import { hourlyPlays, summarizeHistory } from "@/features/library/utils/history-summary";

it("includes plays beyond the first page and counts distinct songs", () => {
  const records = Array.from({ length: 60 }, (_, playedAt) => ({
    trackId: playedAt < 52 ? "a" : "b",
    playedAt,
    listenedSec: 61,
  }));
  expect(summarizeHistory(records)).toEqual({
    plays: 60,
    unique: 2,
    seconds: 3660,
    timed: 60,
  });
});

it("distinguishes missing durations from zero", () => {
  const summary = summarizeHistory([
    { trackId: "a", playedAt: 4, listenedSec: 0 },
    { trackId: "b", playedAt: 3 },
    { trackId: "c", playedAt: 2, listenedSec: 21 },
    { trackId: "d", playedAt: 1 },
  ]);
  expect(summary.timed).toBe(2);
  expect(summary.seconds).toBe(21);
});

it("handles removal of the last play", () => {
  expect(summarizeHistory([])).toEqual({ plays: 0, unique: 0, seconds: 0, timed: 0 });
});

it("counts starts by local hour, including untimed plays and empty hours", () => {
  const { hours } = hourlyPlays(
    [0, 59, 60, 1439].map((minute) => ({
      trackId: "a",
      playedAt: new Date(2026, 11, 26, 0, minute).getTime(),
    })),
  );
  expect(hours).toHaveLength(24);
  expect(hours[0]).toEqual({ hour: 0, plays: 2 });
  expect(hours[1]?.plays).toBe(1);
  expect(hours[2]?.plays).toBe(0);
  expect(hours[23]?.plays).toBe(1);
});

it("keeps a zero baseline for a day with no plays", () => {
  expect(hourlyPlays([]).hours.every((item) => item.plays === 0)).toBe(true);
});
