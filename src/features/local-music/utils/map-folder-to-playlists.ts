import type { LocalFileRecord, LocalFolderRecord, Playlist, PlaylistFolder } from "@/lib/db/db";

export interface MappedFolderSpec {
  pathKey: string;
  segments: string[];
  parentPathKey?: string;
  name: string;
}

export interface MappedPlaylistSpec {
  pathKey: string;
  folderSegments: string[];
  folderPathKey?: string;
  name: string;
  trackIds: string[];
}

export interface MappedPlaylistPlan {
  folders: MappedFolderSpec[];
  playlists: MappedPlaylistSpec[];
  mappedTrackCount: number;
  skippedRootTrackCount: number;
}

export interface AnnotatedPlaylistSpec extends MappedPlaylistSpec {
  exists: boolean;
}

export interface AnnotatedFolderSpec extends MappedFolderSpec {
  exists: boolean;
}

function normalizePathSlashes(raw: string): string {
  return raw.replace(/\\/g, "/");
}

/**
 * Extracts subfolder segments (excluding filename) of a local file relative to its root folder.
 * Returns `[]` when the file lives directly in the root folder or has no usable path info.
 */
export function extractRelativeDirSegments(
  file: Pick<LocalFileRecord, "filePath" | "relativePath"> | undefined,
  folder: Pick<LocalFolderRecord, "name" | "dirPath" | "dirHandle">,
): string[] {
  if (!file) return [];

  if (file.filePath && folder.dirPath) {
    const normRoot = normalizePathSlashes(folder.dirPath).replace(/\/+$/, "");
    const normFile = normalizePathSlashes(file.filePath);
    if (normRoot && normFile.toLowerCase().startsWith(`${normRoot.toLowerCase()}/`)) {
      const rel = normFile.slice(normRoot.length + 1);
      return rel
        .split("/")
        .slice(0, -1)
        .map((segment) => segment.trim())
        .filter(Boolean);
    }
  }

  if (file.relativePath) {
    const segments = normalizePathSlashes(file.relativePath)
      .replace(/^\/+/, "")
      .split("/")
      .slice(0, -1)
      .map((segment) => segment.trim())
      .filter(Boolean);

    // Web `<input webkitdirectory>` and drag-drop webkitEntry paths start with the root folder name.
    if (
      !folder.dirPath &&
      !folder.dirHandle &&
      segments.length > 0 &&
      segments[0].toLowerCase() === folder.name.trim().toLowerCase()
    ) {
      return segments.slice(1);
    }

    return segments;
  }

  return [];
}

function toPathKey(segments: readonly string[]): string {
  return segments.map((segment) => segment.toLowerCase()).join("\0");
}

/**
 * Builds a deterministic plan mapping nested directory segments into Easeify's
 * `PlaylistFolder` + `Playlist` hierarchy:
 * - Leaf subfolders become playlists under their ancestor folders
 *   (e.g. `Galgame OST/Makura/song.mp3` -> Folder `Galgame OST` > Playlist `Makura`).
 * - Single-level subfolders become root-level playlists
 *   (e.g. `Favorites/song.mp3` -> Playlist `Favorites`).
 * - Mixed folders containing both direct tracks and child subfolders become a `PlaylistFolder`
 *   containing both child items and a same-named `Playlist` for the direct tracks.
 */
export function buildFolderPlaylistPlan(
  items: ReadonlyArray<{ trackId: string; dirSegments: readonly string[] }>,
  options?: { rootFolderName?: string },
): MappedPlaylistPlan {
  const rootPrefix = options?.rootFolderName?.trim();
  const directByDir = new Map<string, { segments: string[]; trackIds: string[] }>();
  let skippedRootTrackCount = 0;

  for (const item of items) {
    const cleanSegments = item.dirSegments.map((s) => s.trim()).filter(Boolean);
    const segments = rootPrefix ? [rootPrefix, ...cleanSegments] : cleanSegments;
    if (segments.length === 0) {
      skippedRootTrackCount += 1;
      continue;
    }

    const key = toPathKey(segments);
    const bucket = directByDir.get(key);
    if (bucket) {
      if (!bucket.trackIds.includes(item.trackId)) {
        bucket.trackIds.push(item.trackId);
      }
    } else {
      directByDir.set(key, { segments, trackIds: [item.trackId] });
    }
  }

  // Directories that have at least one nested descendant directory with tracks.
  const parentDirKeys = new Set<string>();
  for (const { segments } of directByDir.values()) {
    for (let depth = 1; depth < segments.length; depth += 1) {
      parentDirKeys.add(toPathKey(segments.slice(0, depth)));
    }
  }

  const folderMap = new Map<string, MappedFolderSpec>();
  const ensureFolderChain = (folderSegments: readonly string[]) => {
    for (let depth = 1; depth <= folderSegments.length; depth += 1) {
      const current = folderSegments.slice(0, depth);
      const pathKey = toPathKey(current);
      if (folderMap.has(pathKey)) continue;
      const parentPathKey = depth > 1 ? toPathKey(current.slice(0, -1)) : undefined;
      folderMap.set(pathKey, {
        pathKey,
        segments: [...current],
        parentPathKey,
        name: current[current.length - 1],
      });
    }
  };

  const playlists: MappedPlaylistSpec[] = [];
  let mappedTrackCount = 0;

  for (const [dirKey, { segments, trackIds }] of directByDir.entries()) {
    const isMixedParent = parentDirKeys.has(dirKey);
    const folderSegments = isMixedParent ? segments : segments.slice(0, -1);
    const playlistName = segments[segments.length - 1];
    ensureFolderChain(folderSegments);

    const folderPathKey = folderSegments.length > 0 ? toPathKey(folderSegments) : undefined;
    playlists.push({
      pathKey: toPathKey([...folderSegments, playlistName]),
      folderSegments: [...folderSegments],
      folderPathKey,
      name: playlistName,
      trackIds,
    });
    mappedTrackCount += trackIds.length;
  }

  const folders = Array.from(folderMap.values()).sort((a, b) => {
    if (a.segments.length !== b.segments.length) return a.segments.length - b.segments.length;
    return a.segments.join("/").localeCompare(b.segments.join("/"), "zh-CN");
  });

  playlists.sort((a, b) => {
    const aPath = [...a.folderSegments, a.name].join("/");
    const bPath = [...b.folderSegments, b.name].join("/");
    return aPath.localeCompare(bPath, "zh-CN");
  });

  return {
    folders,
    playlists,
    mappedTrackCount,
    skippedRootTrackCount,
  };
}

export function findMatchingPlaylistFolder(
  existingFolders: readonly PlaylistFolder[],
  parentId: string | undefined,
  name: string,
): PlaylistFolder | undefined {
  const normalizedTarget = name.trim().toLowerCase();
  const siblings = existingFolders.filter((folder) => (folder.parentId ?? undefined) === parentId);
  return (
    siblings.find((folder) => folder.name.trim() === name.trim()) ??
    siblings.find((folder) => folder.name.trim().toLowerCase() === normalizedTarget)
  );
}

export function findMatchingPlaylist(
  existingPlaylists: readonly Playlist[],
  folderId: string | undefined,
  name: string,
): Playlist | undefined {
  const normalizedTarget = name.trim().toLowerCase();
  const siblings = existingPlaylists.filter(
    (playlist) => (playlist.folderId ?? undefined) === folderId,
  );
  return (
    siblings.find((playlist) => playlist.name.trim() === name.trim()) ??
    siblings.find((playlist) => playlist.name.trim().toLowerCase() === normalizedTarget)
  );
}

/**
 * Annotates a mapping plan against existing folders and playlists to preview
 * which items will be newly created vs merged into existing ones.
 */
export function annotateFolderPlaylistPlan(
  plan: MappedPlaylistPlan,
  existingFolders: readonly PlaylistFolder[],
  existingPlaylists: readonly Playlist[],
): {
  folders: AnnotatedFolderSpec[];
  playlists: AnnotatedPlaylistSpec[];
  newFolderCount: number;
  newPlaylistCount: number;
} {
  const matchedFolderIdByKey = new Map<string, string | undefined>();
  const folders: AnnotatedFolderSpec[] = [];
  let newFolderCount = 0;

  for (const spec of plan.folders) {
    const parentExists = !spec.parentPathKey || matchedFolderIdByKey.has(spec.parentPathKey);
    const parentId = spec.parentPathKey ? matchedFolderIdByKey.get(spec.parentPathKey) : undefined;
    const match = parentExists
      ? findMatchingPlaylistFolder(existingFolders, parentId, spec.name)
      : undefined;

    if (match) {
      matchedFolderIdByKey.set(spec.pathKey, match.id);
      folders.push({ ...spec, exists: true });
    } else {
      newFolderCount += 1;
      folders.push({ ...spec, exists: false });
    }
  }

  const playlists: AnnotatedPlaylistSpec[] = [];
  let newPlaylistCount = 0;

  for (const spec of plan.playlists) {
    const parentExists = !spec.folderPathKey || matchedFolderIdByKey.has(spec.folderPathKey);
    const folderId = spec.folderPathKey ? matchedFolderIdByKey.get(spec.folderPathKey) : undefined;
    const match = parentExists
      ? findMatchingPlaylist(existingPlaylists, folderId, spec.name)
      : undefined;

    if (match) {
      playlists.push({ ...spec, exists: true });
    } else {
      newPlaylistCount += 1;
      playlists.push({ ...spec, exists: false });
    }
  }

  return { folders, playlists, newFolderCount, newPlaylistCount };
}
