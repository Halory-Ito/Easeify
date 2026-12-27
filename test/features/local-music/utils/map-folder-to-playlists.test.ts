import { describe, expect, it } from "vite-plus/test";
import {
  annotateFolderPlaylistPlan,
  buildFolderPlaylistPlan,
  extractRelativeDirSegments,
} from "@/features/local-music/utils/map-folder-to-playlists";
import type { Playlist, PlaylistFolder } from "@/lib/db/db";

describe("map-folder-to-playlists", () => {
  it("extracts subfolder segments from Tauri Windows/POSIX paths and Web relative paths", () => {
    expect(
      extractRelativeDirSegments(
        { filePath: "C:\\Data\\Music\\Galgame OST\\Makura\\song.mp3" },
        { name: "Music", dirPath: "C:\\Data\\Music" },
      ),
    ).toEqual(["Galgame OST", "Makura"]);

    expect(
      extractRelativeDirSegments(
        { filePath: "C:\\Data\\Music\\root.flac" },
        { name: "Music", dirPath: "C:\\Data\\Music\\" },
      ),
    ).toEqual([]);

    expect(
      extractRelativeDirSegments(
        { relativePath: "Galgame OST/Makura/song.mp3" },
        { name: "Music", dirHandle: {} as FileSystemDirectoryHandle },
      ),
    ).toEqual(["Galgame OST", "Makura"]);

    // Web webkitdirectory includes root folder name in relativePath
    expect(
      extractRelativeDirSegments(
        { relativePath: "Music/Galgame OST/Makura/song.mp3" },
        { name: "Music" },
      ),
    ).toEqual(["Galgame OST", "Makura"]);
  });

  it("maps nested subfolders to playlist folders and leaf playlists", () => {
    const plan = buildFolderPlaylistPlan([
      { trackId: "t1", dirSegments: ["Galgame OST", "Makura"] },
      { trackId: "t2", dirSegments: ["Galgame OST", "Makura"] },
      { trackId: "t3", dirSegments: ["Galgame OST", "Key", "Clannad"] },
      { trackId: "t4", dirSegments: ["Favorites"] },
      { trackId: "t5", dirSegments: [] },
    ]);

    expect(plan.folders.map((f) => f.segments.join("/"))).toEqual([
      "Galgame OST",
      "Galgame OST/Key",
    ]);
    expect(
      plan.playlists.map((p) => ({
        path: [...p.folderSegments, p.name].join("/"),
        tracks: p.trackIds,
      })),
    ).toEqual([
      { path: "Favorites", tracks: ["t4"] },
      { path: "Galgame OST/Key/Clannad", tracks: ["t3"] },
      { path: "Galgame OST/Makura", tracks: ["t1", "t2"] },
    ]);
    expect(plan.mappedTrackCount).toBe(4);
    expect(plan.skippedRootTrackCount).toBe(1);
  });

  it("handles mixed folders containing both direct tracks and child subfolders", () => {
    const plan = buildFolderPlaylistPlan([
      { trackId: "t1", dirSegments: ["Galgame OST"] },
      { trackId: "t2", dirSegments: ["Galgame OST", "Makura"] },
    ]);

    expect(plan.folders.map((f) => f.segments)).toEqual([["Galgame OST"]]);
    expect(
      plan.playlists.map((p) => ({
        folder: p.folderSegments,
        name: p.name,
        tracks: p.trackIds,
      })),
    ).toEqual([
      { folder: ["Galgame OST"], name: "Galgame OST", tracks: ["t1"] },
      { folder: ["Galgame OST"], name: "Makura", tracks: ["t2"] },
    ]);
  });

  it("supports wrapping all tracks under the root folder name", () => {
    const plan = buildFolderPlaylistPlan(
      [
        { trackId: "t1", dirSegments: [] },
        { trackId: "t2", dirSegments: ["Makura"] },
      ],
      { rootFolderName: "Music" },
    );

    expect(plan.folders.map((f) => f.segments)).toEqual([["Music"]]);
    expect(
      plan.playlists.map((p) => ({
        folder: p.folderSegments,
        name: p.name,
        tracks: p.trackIds,
      })),
    ).toEqual([
      { folder: ["Music"], name: "Makura", tracks: ["t2"] },
      { folder: ["Music"], name: "Music", tracks: ["t1"] },
    ]);
    expect(plan.skippedRootTrackCount).toBe(0);
  });

  it("annotates existing folders and playlists for merge vs create preview", () => {
    const plan = buildFolderPlaylistPlan([
      { trackId: "t1", dirSegments: ["Galgame OST", "Makura"] },
      { trackId: "t2", dirSegments: ["Galgame OST", "Key"] },
    ]);

    const existingFolders: PlaylistFolder[] = [
      { id: "f-1", name: "Galgame OST", createdAt: 0, updatedAt: 0 },
    ];
    const existingPlaylists: Playlist[] = [
      {
        id: "p-1",
        name: "Makura",
        folderId: "f-1",
        source: "local",
        createdAt: 0,
        updatedAt: 0,
      },
    ];

    const annotated = annotateFolderPlaylistPlan(plan, existingFolders, existingPlaylists);
    expect(annotated.newFolderCount).toBe(0);
    expect(annotated.newPlaylistCount).toBe(1);
    expect(annotated.playlists.map((p) => ({ name: p.name, exists: p.exists }))).toEqual([
      { name: "Key", exists: false },
      { name: "Makura", exists: true },
    ]);
  });
});
