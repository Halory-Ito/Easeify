import { expect, it } from "vite-plus/test";
import { albumLinks } from "@/features/library/utils/album-drop";

it("appends only missing songs in album order after the last occupied position", () => {
  const existing = [{ playlistId: "p", trackId: "b", position: 7, addedAt: 0 }];
  const links = albumLinks("p", ["c", "b", "c", "a"], existing, 10);
  expect(links).toEqual([
    { playlistId: "p", trackId: "c", position: 8, addedAt: 10 },
    { playlistId: "p", trackId: "a", position: 9, addedAt: 10 },
  ]);
  expect(albumLinks("p", ["c", "b", "a"], [...existing, ...links], 20)).toEqual([]);
});

it("starts a new album playlist at position zero", () => {
  expect(albumLinks("p", ["a", "b"], [], 10).map((link) => link.position)).toEqual([0, 1]);
});
