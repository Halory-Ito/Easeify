import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  annotateFolderPlaylistPlan,
  buildFolderPlaylistPlan,
  extractRelativeDirSegments,
  findMatchingPlaylist,
  findMatchingPlaylistFolder,
} from "@/features/local-music/utils/map-folder-to-playlists";
import { resolvePlaylistTracks } from "@/features/local-music/utils/track-variants";
import {
  getEaseifyDb,
  type LocalFolderRecord,
  type Playlist,
  type PlaylistFolder,
  type Track,
} from "@/lib/db/db";

export interface FolderMappingResult {
  createdFolders: number;
  createdPlaylists: number;
  addedTracks: number;
}

export function useFolderPlaylistMapping(
  folder: LocalFolderRecord | null,
  includeRootFolder: boolean,
) {
  const [applying, setApplying] = useState(false);

  const data = useLiveQuery(async () => {
    if (!folder) return null;
    const db = getEaseifyDb();
    if (!db) return null;

    const [folderTracks, allLocalTracks, existingFolders, existingPlaylists] = await Promise.all([
      db.tracks.where("folderId").equals(folder.id).toArray(),
      db.tracks.where("source").equals("local").toArray(),
      db.playlistFolders.toArray(),
      db.playlists.toArray(),
    ]);

    const files = await db.localFiles.bulkGet(folderTracks.map((track) => track.id));
    const items = folderTracks.map((track, idx) => ({
      trackId: track.id,
      dirSegments: extractRelativeDirSegments(files[idx], folder),
    }));

    const missingPathCount = files.filter((file) => !file?.filePath && !file?.relativePath).length;

    return {
      items,
      allLocalTracks,
      existingFolders,
      existingPlaylists,
      totalTrackCount: folderTracks.length,
      missingPathCount,
    };
  }, [folder?.id, folder?.dirPath, folder?.name]);

  const preview = useMemo(() => {
    if (!folder || !data) return null;
    const plan = buildFolderPlaylistPlan(data.items, {
      rootFolderName: includeRootFolder ? folder.name : undefined,
    });
    const annotated = annotateFolderPlaylistPlan(
      plan,
      data.existingFolders,
      data.existingPlaylists,
    );
    return {
      plan,
      ...annotated,
      totalTrackCount: data.totalTrackCount,
      missingPathCount: data.missingPathCount,
    };
  }, [folder, data, includeRootFolder]);

  const applyMapping = useCallback(async (): Promise<FolderMappingResult | null> => {
    if (!folder || !preview || preview.plan.playlists.length === 0 || applying) return null;
    const db = getEaseifyDb();
    if (!db) {
      toast.error("本地数据库不可用");
      return null;
    }

    setApplying(true);
    try {
      const now = Date.now();
      let createdFolders = 0;
      let createdPlaylists = 0;
      let addedTracks = 0;

      await db.transaction(
        "rw",
        [db.playlistFolders, db.playlists, db.playlistTracks, db.tracks],
        async () => {
          const allFolders: PlaylistFolder[] = await db.playlistFolders.toArray();
          const allPlaylists: Playlist[] = await db.playlists.toArray();
          const allLocalTracks: Track[] = await db.tracks.where("source").equals("local").toArray();

          const resolvedFolderIds = new Map<string, string>();

          for (const folderSpec of preview.plan.folders) {
            const parentId = folderSpec.parentPathKey
              ? resolvedFolderIds.get(folderSpec.parentPathKey)
              : undefined;
            const existing = findMatchingPlaylistFolder(allFolders, parentId, folderSpec.name);
            if (existing) {
              resolvedFolderIds.set(folderSpec.pathKey, existing.id);
              continue;
            }

            const created: PlaylistFolder = {
              id: `folder-${crypto.randomUUID()}`,
              name: folderSpec.name,
              parentId,
              createdAt: now,
              updatedAt: now,
            };
            await db.playlistFolders.put(created);
            allFolders.push(created);
            resolvedFolderIds.set(folderSpec.pathKey, created.id);
            createdFolders += 1;
          }

          for (const playlistSpec of preview.plan.playlists) {
            const folderId = playlistSpec.folderPathKey
              ? resolvedFolderIds.get(playlistSpec.folderPathKey)
              : undefined;
            let targetPlaylist = findMatchingPlaylist(allPlaylists, folderId, playlistSpec.name);

            if (!targetPlaylist) {
              targetPlaylist = {
                id: `pl-${crypto.randomUUID()}`,
                name: playlistSpec.name,
                folderId,
                source: "local",
                createdAt: now,
                updatedAt: now,
              };
              await db.playlists.put(targetPlaylist);
              allPlaylists.push(targetPlaylist);
              createdPlaylists += 1;
            }

            const existingLinks = await db.playlistTracks
              .where("playlistId")
              .equals(targetPlaylist.id)
              .sortBy("position");
            const existingStoredTracks = (
              await db.tracks.bulkGet(existingLinks.map((link) => link.trackId))
            ).filter((track): track is Track => track !== undefined);
            const { tracks: resolvedExisting } = resolvePlaylistTracks(
              existingStoredTracks,
              allLocalTracks,
            );

            const occupiedIds = new Set<string>([
              ...existingLinks.map((link) => link.trackId),
              ...resolvedExisting.map((track) => track.id),
            ]);

            let nextPos = existingLinks.reduce((max, item) => Math.max(max, item.position), -1) + 1;
            const toInsert: Array<{
              playlistId: string;
              trackId: string;
              position: number;
              addedAt: number;
            }> = [];

            for (const trackId of playlistSpec.trackIds) {
              if (occupiedIds.has(trackId)) continue;
              occupiedIds.add(trackId);
              toInsert.push({
                playlistId: targetPlaylist.id,
                trackId,
                position: nextPos,
                addedAt: now,
              });
              nextPos += 1;
            }

            if (toInsert.length > 0) {
              await db.playlistTracks.bulkAdd(toInsert);
              await db.playlists.update(targetPlaylist.id, { updatedAt: now });
              addedTracks += toInsert.length;
            }
          }
        },
      );

      const parts: string[] = [];
      if (createdFolders > 0) parts.push(`新建 ${createdFolders} 个文件夹`);
      if (createdPlaylists > 0) parts.push(`新建 ${createdPlaylists} 个歌单`);
      if (addedTracks > 0) parts.push(`添加 ${addedTracks} 首歌曲`);

      toast.success(
        parts.length > 0 ? `映射完成：${parts.join("，")}` : "歌单目录已是最新，暂无新增曲目",
      );

      return { createdFolders, createdPlaylists, addedTracks };
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "映射歌单目录失败");
      return null;
    } finally {
      setApplying(false);
    }
  }, [folder, preview, applying]);

  return {
    isLoading: Boolean(folder) && data === undefined,
    preview,
    applying,
    applyMapping,
  };
}
