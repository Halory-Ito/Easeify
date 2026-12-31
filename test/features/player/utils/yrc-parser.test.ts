import { describe, expect, it } from "vite-plus/test";
import {
  computeYrcWordProgress,
  findActiveYrcIndex,
  parseYrc,
} from "@/features/player/utils/yrc-parser";

describe("yrc-parser", () => {
  it("parses NetEase yrc lines and words while skipping JSON metadata headers", () => {
    const raw = [
      '{"t":0,"c":[{"tx":"作词: テスト"}]}',
      "[10000,2000](10000,500,0)夜(10500,500,0)の(11000,1000,0)向日葵",
      "[13000,1500](13000,750,0)静かに(13750,750,0)揺れる",
    ].join("\n");

    const parsed = parseYrc(raw);
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]).toEqual({
      startSec: 10,
      endSec: 12,
      text: "夜の向日葵",
      words: [
        { startSec: 10, endSec: 10.5, text: "夜" },
        { startSec: 10.5, endSec: 11, text: "の" },
        { startSec: 11, endSec: 12, text: "向日葵" },
      ],
    });
    expect(parsed.lines[1]?.text).toBe("静かに揺れる");
  });

  it("finds active yrc line index and computes per-word progress accurately", () => {
    const parsed = parseYrc(
      "[5000,2000](5000,1000,0)Hello (6000,1000,0)World\n[9000,1000](9000,1000,0)Next",
    );

    expect(findActiveYrcIndex(parsed.lines, 2)).toBe(-1);
    expect(findActiveYrcIndex(parsed.lines, 5.5)).toBe(0);
    expect(findActiveYrcIndex(parsed.lines, 9.2)).toBe(1);

    const firstWord = parsed.lines[0]!.words[0]!;
    expect(computeYrcWordProgress(firstWord, 4.9)).toBe(0);
    expect(computeYrcWordProgress(firstWord, 5.5)).toBeCloseTo(0.5, 5);
    expect(computeYrcWordProgress(firstWord, 6.2)).toBe(1);
  });

  it("handles empty or invalid input cleanly", () => {
    expect(parseYrc("")).toEqual({ lines: [] });
    expect(parseYrc(undefined)).toEqual({ lines: [] });
    expect(parseYrc("plain non-yrc text")).toEqual({ lines: [] });
  });
});
