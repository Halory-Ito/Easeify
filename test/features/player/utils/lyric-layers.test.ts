import { expect, it } from "vite-plus/test";
import { parseLayers, visibleLyrics } from "@/features/player/utils/lyric-layers";

it("aligns secondary layers despite gaps and slight timestamp differences", () => {
  const data = parseLayers("[00:01]A\n[00:03]B", "[00:03.10]C", "[00:01]D");
  expect(visibleLyrics(data, ["原", "译", "音"]).lines.map((line) => line.extra)).toEqual([
    ["D"],
    ["C"],
  ]);
});
it("falls back to available layers and supports plain text", () => {
  const data = parseLayers("A\nB", "C\nD");
  expect(visibleLyrics(data, ["音"]).active).toEqual(["原"]);
  expect(visibleLyrics(data, ["译"]).lines[0].text).toBe("C");
  expect(visibleLyrics(data, ["原", "译"]).lines[1].extra).toEqual(["D"]);
});
