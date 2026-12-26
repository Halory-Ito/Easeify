import { expect, it } from "vite-plus/test";
import { calendarDays } from "@/features/library/utils/history-calendar";
import {
  listeningDuration,
  longestStreak,
  monthlyListening,
} from "@/features/library/utils/monthly-listening";

it("counts a collaboration once per credited artist and preserves untimed plays", () => {
  const songs = new Map([
    ["a", { title: "A", artists: [" X ", "Y", "X"] }],
    ["b", { title: "B", artists: ["Y"] }],
  ]);
  const result = monthlyListening(
    [
      { trackId: "a", playedAt: 1, listenedSec: 60 },
      { trackId: "b", playedAt: 2 },
      { trackId: "a", playedAt: 3, listenedSec: 30 },
      { trackId: "missing", playedAt: 4 },
    ],
    songs,
  );
  expect(result).toMatchObject({ plays: 4, unique: 3, artistCount: 2, timed: 2, seconds: 90 });
  expect(result.favorites).toEqual([
    { name: "Y", count: 3 },
    { name: "X", count: 2 },
  ]);
  expect(result.popular[0]).toMatchObject({ id: "a", count: 2 });
});

it("resets the streak across gaps and ignores duplicate plays", () => {
  const days = calendarDays(
    new Date(2026, 11, 1).getTime(),
    [1, 1, 3, 4, 5, 8].map((d) => new Date(2026, 11, d).getTime()),
  );
  expect(longestStreak(days)).toBe(3);
  expect(longestStreak([])).toBe(0);
});

it("formats listening time across minute and hour boundaries", () => {
  expect(listeningDuration(59)).toBe("59 秒");
  expect(listeningDuration(60)).toBe("1 分 0 秒");
  expect(listeningDuration(3720)).toBe("1 小时 2 分");
});
