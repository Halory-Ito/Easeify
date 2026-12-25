import { describe, expect, it } from "vite-plus/test";
import {
  buildFolderSelectOptions,
  canMoveFolder,
  getDescendantFolderIds,
  getFolderBreadcrumbs,
} from "@/features/library/utils/folder-tree";
import type { PlaylistFolder } from "@/lib/db/db";

const sampleFolders: PlaylistFolder[] = [
  { id: "f1", name: "华语", createdAt: 1, updatedAt: 1 },
  { id: "f2", name: "经典老歌", parentId: "f1", createdAt: 2, updatedAt: 2 },
  { id: "f3", name: "90年代", parentId: "f2", createdAt: 3, updatedAt: 3 },
  { id: "f4", name: "纯音乐", createdAt: 4, updatedAt: 4 },
];

describe("folder-tree utilities", () => {
  it("builds breadcrumbs from root to target nested folder", () => {
    const chain = getFolderBreadcrumbs(sampleFolders, "f3");
    expect(chain.map((f) => f.id)).toEqual(["f1", "f2", "f3"]);
  });

  it("collects self and all nested descendants", () => {
    const descendants = getDescendantFolderIds(sampleFolders, "f1");
    expect(Array.from(descendants).sort()).toEqual(["f1", "f2", "f3"]);
  });

  it("prevents moving a folder into itself or its descendants", () => {
    expect(canMoveFolder(sampleFolders, "f1", "f1")).toBe(false);
    expect(canMoveFolder(sampleFolders, "f1", "f2")).toBe(false);
    expect(canMoveFolder(sampleFolders, "f1", "f3")).toBe(false);
    expect(canMoveFolder(sampleFolders, "f1", "f4")).toBe(true);
    expect(canMoveFolder(sampleFolders, "f3", undefined)).toBe(true);
  });

  it("builds indented path labels while excluding forbidden targets", () => {
    const exclude = getDescendantFolderIds(sampleFolders, "f2");
    const options = buildFolderSelectOptions(sampleFolders, exclude);
    expect(options.map((o) => ({ id: o.id, label: o.label }))).toEqual([
      { id: "f4", label: "纯音乐" },
      { id: "f1", label: "华语" },
    ]);
  });
});
