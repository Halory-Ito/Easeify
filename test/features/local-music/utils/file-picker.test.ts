import { describe, expect, it } from "vite-plus/test";
import { extractDroppedFolder } from "@/features/local-music/utils/file-picker";

describe("extractDroppedFolder", () => {
  it("preserves directory handle and folderName when dropping an empty folder", async () => {
    const emptyDirHandle = {
      kind: "directory",
      name: "EmptyMusic",
      async *values() {
        // empty directory
      },
    } as unknown as FileSystemDirectoryHandle;

    const dataTransfer = {
      items: [
        {
          getAsFileSystemHandle: async () => emptyDirHandle,
        },
      ],
      files: [],
    } as unknown as DataTransfer;

    const result = await extractDroppedFolder(dataTransfer);
    expect(result).toEqual({
      entries: [],
      dirHandle: emptyDirHandle,
      folderName: "EmptyMusic",
    });
  });

  it("preserves folderName when dropping an empty directory via webkitGetAsEntry", async () => {
    const emptyEntry = {
      isFile: false,
      isDirectory: true,
      name: "Downloads",
      fullPath: "/Downloads",
      createReader: () => ({
        readEntries: (cb: (entries: FileSystemEntry[]) => void) => cb([]),
      }),
    } as unknown as FileSystemDirectoryEntry;

    const dataTransfer = {
      items: [
        {
          webkitGetAsEntry: () => emptyEntry,
        },
      ],
      files: [],
    } as unknown as DataTransfer;

    const result = await extractDroppedFolder(dataTransfer);
    expect(result).toEqual({
      entries: [],
      folderName: "Downloads",
    });
  });
});
