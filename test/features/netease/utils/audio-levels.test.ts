import { it, expect } from "vite-plus/test";
import { playbackQualityChoices, preferredQuality } from "@/features/netease/utils/audio-levels";

it("keeps the loaded stream and all available tiers enabled in ascending order", () => {
  const options = playbackQualityChoices(
    [
      { level: "lossless", playable: false },
      { level: "standard", playable: true },
      { level: "hires", playable: false },
      { level: "exhigh", playable: true },
    ],
    "lossless",
  );
  expect(options.filter((item) => item.playable).map((item) => item.level)).toEqual([
    "standard",
    "exhigh",
    "lossless",
  ]);
});
it("only enables the actual stream when probes are missing", () => {
  expect(
    playbackQualityChoices(undefined, "sky")
      .filter((item) => item.playable)
      .map((item) => item.level),
  ).toEqual(["sky"]);
  expect(playbackQualityChoices([], null).some((item) => item.playable)).toBe(false);
});

it("selects the current stream before the playback setting and falls back to the best available quality", () => {
  const available = [
    { level: "standard", playable: true },
    { level: "exhigh", playable: true },
  ] as const;
  expect(
    preferredQuality(playbackQualityChoices(available, "lossless"), "lossless", "standard"),
  ).toBe("lossless");
  const options = playbackQualityChoices(available, null);
  expect(preferredQuality(options, null, "standard")).toBe("standard");
  expect(preferredQuality(options, null, "hires")).toBe("exhigh");
  expect(preferredQuality([], null, "hires")).toBeNull();
});
