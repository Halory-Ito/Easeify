import { expect, it } from "vite-plus/test";
import { compareSidebarOrder, moveInSidebar } from "@/features/library/utils/sidebar-order";

const items = [
  { id: "a" },
  { id: "b" },
  { id: "c", folderId: "folder" },
  { id: "d", folderId: "folder" },
];

it("moves a playlist into a folder, across folders and back to root", () => {
  expect(moveInSidebar(items, "a", "folder").at(-1)).toEqual({
    id: "a",
    folderId: "folder",
    sidebarOrder: 2,
  });
  expect(moveInSidebar(items, "c", "nested")).toEqual([
    { id: "c", folderId: "nested", sidebarOrder: 0 },
  ]);
  expect(moveInSidebar(items, "c").at(-1)).toEqual({
    id: "c",
    folderId: undefined,
    sidebarOrder: 2,
  });
});

it("inserts before or after the destination and restores saved order", () => {
  expect(moveInSidebar(items, "a", "folder", "d").map((x) => x.id)).toEqual(["c", "a", "d"]);
  const changed = moveInSidebar(items, "a", undefined, "b", true);
  expect(
    changed
      .reverse()
      .sort(compareSidebarOrder)
      .map((x) => x.id),
  ).toEqual(["b", "a"]);
});

it("ignores self drops, stale targets and unchanged positions", () => {
  expect(moveInSidebar(items, "a", undefined, "a")).toEqual([]);
  expect(moveInSidebar(items, "a", "folder", "missing")).toEqual([]);
  expect(moveInSidebar(items, "a", undefined, "b")).toEqual([]);
  expect(moveInSidebar(items, "d", "folder")).toEqual([]);
});
