import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  entriesFromFileList,
  isUserCancelError,
  pickLocalDirectoryHandle,
  queryDirectoryReadPermission,
  scanDirectoryHandle,
} from "@/features/local-music/utils/file-picker";
import { type Layer, parseLayers, visibleLyrics } from "@/features/player/utils/lyric-layers";
import { usePlayerStore } from "@/features/player/stores/player-store";
import {
  buildLocalTrackId,
  buildLocalTrackIdFromMeta,
  getFileExtension,
  type LocalFileEntry,
  pairAudioEntriesWithLrc,
  parseLocalAudioFile,
  stripFileExtension,
} from "@/features/local-music/utils/parse-audio-file";
import { scheduleFolderScans } from "@/features/local-music/utils/scan-schedule";
import { mergeLocalTrackVariants } from "@/features/local-music/utils/track-variants";
import { scheduleAutoScrapeForTracks } from "@/features/scraper/utils/auto-scrape-runner";
import { getEaseifyDb, type LocalFolderRecord, type Track } from "@/lib/db/db";
import {
  isTauriRuntime,
  pickNativeDirectory,
  readNativeFileBytes,
  scanNativeMusicFolder,
  type TauriScannedFile,
} from "@/lib/tauri";

// Shared by the application scheduler and the settings page in this window.
let scanRunning = false;
const pendingDownloads = new Map<string, () => void>();
function finishScan() {
  scanRunning = false;
  const next = pendingDownloads.entries().next().value;
  if (next) {
    pendingDownloads.delete(next[0]);
    next[1]();
  }
}

export interface ImportProgress {
  importing: boolean;
  processed: number;
  total: number;
  importedCount: number;
  error: string | null;
}

export function useLocalTracks(): {
  tracks: Track[];
  isLoading: boolean;
} {
  const tracks = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    const items = await db.tracks.where("source").equals("local").toArray();
    return mergeLocalTrackVariants(items).sort((a, b) => b.addedAt - a.addedAt);
  }, []);

  return {
    tracks: tracks ?? [],
    isLoading: tracks === undefined,
  };
}

export function useLocalFolders(): {
  folders: LocalFolderRecord[];
  isLoading: boolean;
} {
  const folders = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    const [folderList, localTracks] = await Promise.all([
      db.localFolders.orderBy("addedAt").reverse().toArray(),
      db.tracks.where("source").equals("local").toArray(),
    ]);

    const countByFolder = new Map<string, number>();
    for (const track of localTracks) {
      if (!track.folderId) continue;
      countByFolder.set(track.folderId, (countByFolder.get(track.folderId) ?? 0) + 1);
    }

    return folderList.map((folder) => ({
      ...folder,
      trackCount: countByFolder.get(folder.id) ?? 0,
    }));
  }, []);

  return {
    folders: folders ?? [],
    isLoading: folders === undefined,
  };
}

/**
 * Resolves a cover URL for a track, playlist, or folder from either a remote URL
 * or a Blob stored in Dexie's `covers` table.
 */
export function useTrackCoverUrl(entityId?: string, remoteCoverUrl?: string): string | null {
  const coverRecord = useLiveQuery(async () => {
    if (!entityId) return null;
    const db = getEaseifyDb();
    if (!db) return null;
    return (await db.covers.get(entityId)) ?? null;
  }, [entityId]);

  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!coverRecord?.blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverRecord.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [coverRecord]);

  if (coverRecord === undefined && entityId) return null;
  return objectUrl ?? remoteCoverUrl ?? null;
}

export function useTrackLyrics(trackId?: string) {
  const record = useLiveQuery(async () => {
    if (!trackId) return null;
    const db = getEaseifyDb();
    if (!db) return null;
    return (await db.lyrics.get(trackId)) ?? null;
  }, [trackId]);

  const selected = usePlayerStore((state) => state.lyricLayers);
  const data = useMemo(
    () => parseLayers(record?.lrc, record?.tlyric, record?.romalrc),
    [record?.lrc, record?.tlyric, record?.romalrc],
  );
  const lyrics = useMemo(() => visibleLyrics(data, selected), [data, selected]);
  function toggle(key: Layer) {
    if (!lyrics.available.includes(key)) return;
    const next = lyrics.active.includes(key)
      ? lyrics.active.filter((item) => item !== key)
      : [...lyrics.active, key];
    if (next.length) usePlayerStore.setState({ lyricLayers: next });
  }

  return {
    lyrics,
    layersData: data,
    yrc: record?.yrc,
    toggle,
    isLoading: trackId !== undefined && record === undefined,
  };
}

async function decodeBytesWithEncodingFallback(bytes: Uint8Array): Promise<string> {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("gb18030").decode(bytes);
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  }
}

async function readTextWithEncodingFallback(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return decodeBytesWithEncodingFallback(new Uint8Array(buffer));
}

function pairTauriScannedFiles(files: TauriScannedFile[]): Array<{
  audio: TauriScannedFile;
  lrc?: TauriScannedFile;
}> {
  const lrcByPath = new Map<string, TauriScannedFile>();
  const lrcByBase = new Map<string, TauriScannedFile>();
  const audioFiles: TauriScannedFile[] = [];

  for (const item of files) {
    if (getFileExtension(item.name) === "lrc") {
      lrcByPath.set(stripFileExtension(item.relativePath).toLowerCase(), item);
      lrcByBase.set(stripFileExtension(item.name).toLowerCase(), item);
    } else {
      audioFiles.push(item);
    }
  }

  return audioFiles.map((audio) => {
    const pathKey = stripFileExtension(audio.relativePath).toLowerCase();
    const baseKey = stripFileExtension(audio.name).toLowerCase();
    return {
      audio,
      lrc: lrcByPath.get(pathKey) ?? lrcByBase.get(baseKey),
    };
  });
}

function formatScanDiffSummary(addedCount: number, removedCount: number): string {
  if (addedCount > 0 && removedCount > 0) {
    return `新增 ${addedCount} 首，移除 ${removedCount} 首`;
  }
  if (addedCount > 0) {
    return `新增 ${addedCount} 首歌曲`;
  }
  if (removedCount > 0) {
    return `移除 ${removedCount} 首已删除歌曲`;
  }
  return "暂无曲目变动";
}

async function pruneRemovedFolderTracks(
  folderId: string,
  existingTracks: Track[],
  seenTrackIds: Set<string>,
): Promise<number> {
  const db = getEaseifyDb();
  if (!db) return 0;

  const removedTrackIds = existingTracks
    .filter((track) => track.folderId === folderId && !seenTrackIds.has(track.id))
    .map((track) => track.id);

  if (removedTrackIds.length === 0) return 0;

  await db.transaction(
    "rw",
    [db.tracks, db.covers, db.lyrics, db.localFiles, db.playlistTracks, db.playHistory],
    async () => {
      await db.tracks.bulkDelete(removedTrackIds);
      await db.covers.bulkDelete(removedTrackIds);
      await db.lyrics.bulkDelete(removedTrackIds);
      await db.localFiles.bulkDelete(removedTrackIds);
      await db.playlistTracks.where("trackId").anyOf(removedTrackIds).delete();
      await db.playHistory.where("trackId").anyOf(removedTrackIds).delete();
    },
  );

  return removedTrackIds.length;
}

async function syncNativeTauriFolderIncremental(
  folderId: string,
  dirPath: string,
  onProgress?: (processed: number, total: number, added: number) => void,
): Promise<{ addedCount: number; removedCount: number; totalCount: number; addedTracks: Track[] }> {
  const db = getEaseifyDb();
  if (!db) return { addedCount: 0, removedCount: 0, totalCount: 0, addedTracks: [] };

  const scanned = await scanNativeMusicFolder(dirPath);
  const pairs = pairTauriScannedFiles(scanned);
  const existingTracks = await db.tracks.where("source").equals("local").toArray();
  const existingById = new Map(existingTracks.map((track) => [track.id, track]));
  const seenTrackIds = new Set<string>();

  let addedCount = 0;
  const addedTracks: Track[] = [];

  for (let i = 0; i < pairs.length; i += 1) {
    const { audio, lrc } = pairs[i];
    let trackId = buildLocalTrackIdFromMeta(audio.name, audio.size, audio.lastModifiedMs);
    if (seenTrackIds.has(trackId)) {
      // Disambiguate identical files living in different subfolders
      trackId = buildLocalTrackIdFromMeta(audio.relativePath, audio.size, audio.lastModifiedMs);
    }
    seenTrackIds.add(trackId);
    const existing = existingById.get(trackId);

    if (existing) {
      if (!existing.hasLyrics && lrc) {
        const lrcBytes = await readNativeFileBytes(lrc.path);
        const lrcText = (await decodeBytesWithEncodingFallback(lrcBytes)).trim();
        if (lrcText) {
          const now = Date.now();
          await db.transaction("rw", [db.tracks, db.lyrics], async () => {
            await db.lyrics.put({ trackId, lrc: lrcText, updatedAt: now });
            await db.tracks.update(trackId, { hasLyrics: true, folderId });
          });
        }
      } else if (existing.folderId !== folderId) {
        await db.tracks.update(trackId, { folderId });
      }
      // Keep stored OS file path & relative path in sync if the file moved within the folder
      const storedFile = await db.localFiles.get(trackId);
      if (
        storedFile &&
        (storedFile.filePath !== audio.path || storedFile.relativePath !== audio.relativePath)
      ) {
        await db.localFiles.update(trackId, {
          filePath: audio.path,
          relativePath: audio.relativePath,
          updatedAt: Date.now(),
        });
      }
      onProgress?.(i + 1, pairs.length, addedCount);
      continue;
    }

    const audioBytes = await readNativeFileBytes(audio.path);
    const audioBuffer = new Uint8Array(audioBytes.byteLength);
    audioBuffer.set(audioBytes);
    const file = new File([audioBuffer], audio.name, {
      lastModified: audio.lastModifiedMs,
    });

    const externalLrc = lrc
      ? await decodeBytesWithEncodingFallback(await readNativeFileBytes(lrc.path))
      : undefined;

    const parsed = await parseLocalAudioFile(file, externalLrc);
    const now = Date.now();
    const nextTrack: Track = {
      ...parsed.track,
      id: trackId,
      sourceId: trackId,
      folderId,
      liked: false,
      addedAt: now,
    };

    await db.transaction("rw", [db.tracks, db.covers, db.lyrics, db.localFiles], async () => {
      await db.tracks.put(nextTrack);

      if (parsed.coverBlob) {
        await db.covers.put({
          trackId,
          blob: parsed.coverBlob,
          mimeType: parsed.coverMimeType ?? "image/jpeg",
          updatedAt: now,
        });
      }

      if (parsed.lyricsText) {
        await db.lyrics.put({
          trackId,
          lrc: parsed.lyricsText,
          updatedAt: now,
        });
      }

      await db.localFiles.put({
        trackId,
        filePath: audio.path,
        relativePath: audio.relativePath,
        mimeType: file.type || "audio/mpeg",
        fileSize: audio.size,
        fileName: audio.name,
        updatedAt: now,
      });
    });

    existingById.set(trackId, nextTrack);
    addedTracks.push(nextTrack);
    addedCount += 1;
    onProgress?.(i + 1, pairs.length, addedCount);
    // Yield to browser event loop between tracks to keep UI responsive
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const removedCount = await pruneRemovedFolderTracks(folderId, existingTracks, seenTrackIds);
  const folderTrackCount = await db.tracks.where("folderId").equals(folderId).count();
  await db.localFolders.update(folderId, {
    trackCount: folderTrackCount,
    lastScannedAt: Date.now(),
  });

  return { addedCount, removedCount, totalCount: folderTrackCount, addedTracks };
}

export function useLocalMusicImport() {
  const [progress, setProgress] = useState<ImportProgress>({
    importing: false,
    processed: 0,
    total: 0,
    importedCount: 0,
    error: null,
  });

  const importEntries = useCallback(
    async (entries: LocalFileEntry[], options?: { folderId?: string; allowEmpty?: boolean }) => {
      const db = getEaseifyDb();
      if (!db) return 0;

      const pairs = pairAudioEntriesWithLrc(entries);
      if (pairs.length === 0) {
        setProgress({
          importing: false,
          processed: 0,
          total: 0,
          importedCount: 0,
          error: options?.allowEmpty
            ? null
            : "未在所选内容中检测到支持的音频文件（支持 MP3 / FLAC / WAV / M4A / OGG / OPUS）",
        });
        return 0;
      }

      setProgress({
        importing: true,
        processed: 0,
        total: pairs.length,
        importedCount: 0,
        error: null,
      });

      let importedCount = 0;
      const addedTracks: Track[] = [];

      try {
        for (let i = 0; i < pairs.length; i += 1) {
          const { entry, lrcFile } = pairs[i];
          const externalLrc = lrcFile ? await readTextWithEncodingFallback(lrcFile) : undefined;
          const parsed = await parseLocalAudioFile(entry.file, externalLrc);
          const now = Date.now();
          let insertedTrack: Track | null = null;

          await db.transaction("rw", [db.tracks, db.covers, db.lyrics, db.localFiles], async () => {
            const existing = await db.tracks.get(parsed.track.id);
            const nextTrack: Track = {
              ...parsed.track,
              onlineMatch: existing?.onlineMatch,
              folderId: options?.folderId ?? existing?.folderId,
              liked: existing?.liked ?? false,
              addedAt: existing?.addedAt ?? now,
            };
            await db.tracks.put(nextTrack);
            if (!existing) {
              insertedTrack = nextTrack;
            }

            if (parsed.coverBlob) {
              await db.covers.put({
                trackId: parsed.track.id,
                blob: parsed.coverBlob,
                mimeType: parsed.coverMimeType ?? "image/jpeg",
                updatedAt: now,
              });
            }

            if (parsed.lyricsText) {
              await db.lyrics.put({
                trackId: parsed.track.id,
                lrc: parsed.lyricsText,
                updatedAt: now,
              });
            }

            await db.localFiles.put({
              trackId: parsed.track.id,
              relativePath: entry.relativePath,
              fileHandle: entry.fileHandle,
              fileBlob: entry.fileHandle ? undefined : entry.file,
              mimeType: entry.file.type || "audio/mpeg",
              fileSize: entry.file.size,
              fileName: entry.file.name,
              updatedAt: now,
            });
          });

          if (insertedTrack) {
            addedTracks.push(insertedTrack);
          }

          importedCount += 1;
          setProgress({
            importing: true,
            processed: i + 1,
            total: pairs.length,
            importedCount,
            error: null,
          });
        }

        setProgress({
          importing: false,
          processed: pairs.length,
          total: pairs.length,
          importedCount,
          error: null,
        });
        if (addedTracks.length > 0) {
          void scheduleAutoScrapeForTracks(addedTracks, { silent: false });
        }
        return importedCount;
      } catch (err) {
        const message = err instanceof Error ? err.message : "读取本地音频时发生未知错误";
        setProgress((prev) => ({
          ...prev,
          importing: false,
          error: message,
        }));
        return importedCount;
      }
    },
    [],
  );

  const addLocalFolderWithHandle = useCallback(async () => {
    const db = getEaseifyDb();
    if (!db) {
      toast.error("本地数据库不可用");
      return null;
    }

    let picked: { dirHandle: FileSystemDirectoryHandle; name: string } | null;
    try {
      picked = await pickLocalDirectoryHandle();
    } catch (err) {
      if (isUserCancelError(err)) return null;
      throw err;
    }
    if (!picked) return null;

    const toastId = toast.loading(`正在扫描「${picked.name}」...`);
    setProgress({
      importing: true,
      processed: 0,
      total: 0,
      importedCount: 0,
      error: null,
    });

    try {
      const entries = await scanDirectoryHandle(picked.dirHandle);
      if (!entries) {
        const message = "未获得该文件夹的读取权限";
        setProgress((prev) => ({ ...prev, importing: false, error: message }));
        toast.error(message, { id: toastId });
        return null;
      }

      const folderId = `dir-${crypto.randomUUID()}`;
      const count = await importEntries(entries, { folderId, allowEmpty: true });

      const now = Date.now();
      const record: LocalFolderRecord = {
        id: folderId,
        name: picked.name,
        dirHandle: picked.dirHandle,
        trackCount: count,
        lastScannedAt: now,
        addedAt: now,
      };

      try {
        await db.localFolders.put(record);
      } catch {
        // Fallback when IndexedDB cannot clone FileSystemDirectoryHandle
        await db.localFolders.put({ ...record, dirHandle: undefined });
      }
      toast.success(
        count > 0 ? `扫描完成，已同步「${record.name}」` : `已添加空文件夹「${record.name}」`,
        { id: toastId },
      );
      return record;
    } catch (err) {
      const message = err instanceof Error ? err.message : "扫描本地文件夹失败";
      setProgress((prev) => ({ ...prev, importing: false, error: message }));
      toast.error(message, { id: toastId });
      return null;
    }
  }, [importEntries]);

  const addLocalFolderFromEntries = useCallback(
    async (
      entries: LocalFileEntry[],
      existingFolderId?: string,
      options?: { dirHandle?: FileSystemDirectoryHandle; folderName?: string },
    ) => {
      const db = getEaseifyDb();
      if (!db) {
        toast.error("本地数据库不可用");
        return null;
      }

      const firstPath = entries[0]?.relativePath ?? "";
      const fallbackName = firstPath.includes("/") ? firstPath.split("/")[0] : "本地文件夹";
      const existing = existingFolderId ? await db.localFolders.get(existingFolderId) : undefined;
      const folderName = existing?.name ?? (options?.folderName || fallbackName);
      const folderId = existingFolderId ?? `dir-${crypto.randomUUID()}`;
      const toastId = toast.loading(`正在扫描「${folderName}」...`);

      try {
        if (existingFolderId) {
          const { addedCount, removedCount, totalCount, addedTracks } = await syncFolderIncremental(
            folderId,
            entries,
          );
          const now = Date.now();
          const record: LocalFolderRecord = {
            id: folderId,
            name: folderName,
            dirHandle: options?.dirHandle ?? existing?.dirHandle,
            trackCount: totalCount,
            lastScannedAt: now,
            addedAt: existing?.addedAt ?? now,
          };
          try {
            await db.localFolders.put(record);
          } catch {
            await db.localFolders.put({ ...record, dirHandle: undefined });
          }
          toast.success(`扫描完成，${formatScanDiffSummary(addedCount, removedCount)}`, {
            id: toastId,
          });
          if (addedTracks.length > 0) {
            void scheduleAutoScrapeForTracks(addedTracks, { silent: false });
          }
          return record;
        }

        const allowEmptyFolder = Boolean(options?.dirHandle || options?.folderName);
        const count = await importEntries(entries, { folderId, allowEmpty: allowEmptyFolder });
        if (count === 0 && !allowEmptyFolder) {
          toast.error("未检测到支持的音频文件（支持 MP3 / FLAC / WAV / M4A / OGG / OPUS）", {
            id: toastId,
          });
          return null;
        }

        const now = Date.now();
        const record: LocalFolderRecord = {
          id: folderId,
          name: folderName,
          dirHandle: options?.dirHandle ?? existing?.dirHandle,
          trackCount: count,
          lastScannedAt: now,
          addedAt: existing?.addedAt ?? now,
        };
        try {
          await db.localFolders.put(record);
        } catch {
          await db.localFolders.put({ ...record, dirHandle: undefined });
        }
        toast.success(
          count > 0 ? `扫描完成，已同步「${record.name}」` : `已添加空文件夹「${record.name}」`,
          { id: toastId },
        );
        return record;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "扫描本地文件夹失败", { id: toastId });
        return null;
      }
    },
    [importEntries],
  );

  const addLocalFolderFromFileList = useCallback(
    async (fileList: FileList, existingFolderId?: string) => {
      return addLocalFolderFromEntries(entriesFromFileList(fileList), existingFolderId);
    },
    [addLocalFolderFromEntries],
  );

  const addNativeTauriFolder = useCallback(async () => {
    const db = getEaseifyDb();
    if (!db || !isTauriRuntime()) return null;

    const picked = await pickNativeDirectory();
    if (!picked) return null;

    const toastId = toast.loading(`正在扫描「${picked.name}」...`);
    setProgress({
      importing: true,
      processed: 0,
      total: 0,
      importedCount: 0,
      error: null,
    });

    try {
      const existingFolders = await db.localFolders.toArray();
      const matched = existingFolders.find((item) => item.dirPath === picked.path);
      const folderId = matched?.id ?? `dir-${crypto.randomUUID()}`;
      const now = Date.now();

      if (!matched) {
        await db.localFolders.put({
          id: folderId,
          name: picked.name,
          dirPath: picked.path,
          trackCount: 0,
          lastScannedAt: now,
          addedAt: now,
        });
      }

      const { addedCount, removedCount, totalCount, addedTracks } =
        await syncNativeTauriFolderIncremental(folderId, picked.path, (processed, total, added) => {
          setProgress({
            importing: true,
            processed,
            total,
            importedCount: added,
            error: null,
          });
        });

      setProgress({
        importing: false,
        processed: totalCount,
        total: totalCount,
        importedCount: addedCount > 0 ? addedCount : totalCount,
        error: null,
      });

      toast.success(
        !matched && totalCount === 0
          ? `已添加空文件夹「${picked.name}」`
          : `扫描完成，${formatScanDiffSummary(addedCount, removedCount)}`,
        {
          id: toastId,
        },
      );

      if (addedTracks.length > 0) {
        void scheduleAutoScrapeForTracks(addedTracks, { silent: false });
      }

      return (await db.localFolders.get(folderId)) ?? null;
    } catch (err) {
      const message = err instanceof Error ? err.message : "扫描本地目录失败";
      setProgress((prev) => ({ ...prev, importing: false, error: message }));
      toast.error(message, { id: toastId });
      return null;
    }
  }, []);

  const scanSingleFolder = useCallback(async (folder: LocalFolderRecord) => {
    const db = getEaseifyDb();
    if (!db) {
      toast.error("本地数据库不可用");
      return 0;
    }

    const toastId = toast.loading(`正在扫描「${folder.name}」...`);

    if (folder.dirPath && isTauriRuntime()) {
      setProgress({
        importing: true,
        processed: 0,
        total: 0,
        importedCount: 0,
        error: null,
      });
      try {
        const { addedCount, removedCount, totalCount, addedTracks } =
          await syncNativeTauriFolderIncremental(
            folder.id,
            folder.dirPath,
            (processed, total, added) => {
              setProgress({
                importing: true,
                processed,
                total,
                importedCount: added,
                error: null,
              });
            },
          );
        setProgress({
          importing: false,
          processed: totalCount,
          total: totalCount,
          importedCount: addedCount,
          error: null,
        });
        toast.success(`扫描完成，${formatScanDiffSummary(addedCount, removedCount)}`, {
          id: toastId,
        });
        if (addedTracks.length > 0) {
          void scheduleAutoScrapeForTracks(addedTracks, { silent: false });
        }
        return addedCount;
      } catch (err) {
        const message = err instanceof Error ? err.message : "重新扫描本地目录失败";
        setProgress((prev) => ({ ...prev, importing: false, error: message }));
        toast.error(message, { id: toastId });
        return 0;
      }
    }

    if (!folder.dirHandle) {
      const message = "该目录是以文件快照方式导入的，请重新添加文件夹以更新";
      setProgress((prev) => ({ ...prev, error: message }));
      toast.error(message, { id: toastId });
      return 0;
    }

    setProgress({
      importing: true,
      processed: 0,
      total: 0,
      importedCount: 0,
      error: null,
    });
    try {
      const entries = await scanDirectoryHandle(folder.dirHandle);
      if (!entries) {
        const message = "未获得该文件夹的读取权限";
        setProgress((prev) => ({ ...prev, importing: false, error: message }));
        toast.error(message, { id: toastId });
        return 0;
      }

      const { addedCount, removedCount, totalCount, addedTracks } = await syncFolderIncremental(
        folder.id,
        entries,
      );
      setProgress({
        importing: false,
        processed: totalCount,
        total: totalCount,
        importedCount: addedCount,
        error: null,
      });
      toast.success(`扫描完成，${formatScanDiffSummary(addedCount, removedCount)}`, {
        id: toastId,
      });
      if (addedTracks.length > 0) {
        void scheduleAutoScrapeForTracks(addedTracks, { silent: false });
      }
      return addedCount;
    } catch (err) {
      const message = err instanceof Error ? err.message : "重新扫描本地目录失败";
      setProgress((prev) => ({ ...prev, importing: false, error: message }));
      toast.error(message, { id: toastId });
      return 0;
    }
  }, []);

  const rescanLocalFolder = useCallback(
    async (folder: LocalFolderRecord) => {
      if (scanRunning) {
        toast.info("正在扫描本地文件夹，请稍后再试");
        return 0;
      }
      scanRunning = true;
      try {
        return await scanSingleFolder(folder);
      } finally {
        finishScan();
      }
    },
    [scanSingleFolder],
  );

  const removeLocalFolder = useCallback(async (folderId: string) => {
    const db = getEaseifyDb();
    if (!db) return;

    await db.transaction(
      "rw",
      [db.localFolders, db.tracks, db.covers, db.lyrics, db.localFiles, db.playlistTracks],
      async () => {
        const tracks = await db.tracks.where("folderId").equals(folderId).toArray();
        const trackIds = tracks.map((item) => item.id);
        if (trackIds.length > 0) {
          await db.tracks.bulkDelete(trackIds);
          await db.covers.bulkDelete(trackIds);
          await db.lyrics.bulkDelete(trackIds);
          await db.localFiles.bulkDelete(trackIds);
          await db.playlistTracks.where("trackId").anyOf(trackIds).delete();
        }
        await db.localFolders.delete(folderId);
      },
    );
  }, []);

  const deleteLocalTrack = useCallback(async (trackId: string) => {
    const db = getEaseifyDb();
    if (!db) return;
    await db.transaction(
      "rw",
      [db.tracks, db.covers, db.lyrics, db.localFiles, db.playlistTracks],
      async () => {
        await db.tracks.delete(trackId);
        await db.covers.delete(trackId);
        await db.lyrics.delete(trackId);
        await db.localFiles.delete(trackId);
        await db.playlistTracks.where("trackId").equals(trackId).delete();
      },
    );
  }, []);

  return {
    progress,
    importEntries,
    addNativeTauriFolder,
    addLocalFolderWithHandle,
    addLocalFolderFromEntries,
    addLocalFolderFromFileList,
    rescanLocalFolder,
    scanAfterDownload: useCallback(
      (folder: LocalFolderRecord) => {
        const run = () => {
          void rescanLocalFolder(folder);
        };
        if (scanRunning) pendingDownloads.set(folder.id, run);
        else run();
      },
      [rescanLocalFolder],
    ),
    removeLocalFolder,
    deleteLocalTrack,
  };
}

/**
 * Incrementally imports only newly added audio files (or newly added `.lrc` lyrics
 * for existing tracks) inside a configured local folder.
 */
async function syncFolderIncremental(
  folderId: string,
  entries: LocalFileEntry[],
): Promise<{ addedCount: number; removedCount: number; totalCount: number; addedTracks: Track[] }> {
  const db = getEaseifyDb();
  if (!db) return { addedCount: 0, removedCount: 0, totalCount: 0, addedTracks: [] };

  const pairs = pairAudioEntriesWithLrc(entries);
  const existingTracks = await db.tracks.where("source").equals("local").toArray();
  const existingById = new Map(existingTracks.map((track) => [track.id, track]));
  const seenTrackIds = new Set<string>();

  let addedCount = 0;
  const addedTracks: Track[] = [];

  for (const { entry, lrcFile } of pairs) {
    let trackId = buildLocalTrackId(entry.file);
    if (seenTrackIds.has(trackId)) {
      trackId = buildLocalTrackIdFromMeta(
        entry.relativePath || entry.file.name,
        entry.file.size,
        entry.file.lastModified,
      );
    }
    seenTrackIds.add(trackId);
    const existing = existingById.get(trackId);

    if (existing) {
      // Backfill folderId or newly added external .lrc without re-parsing audio bytes
      if (!existing.hasLyrics && lrcFile) {
        const lrcText = (await readTextWithEncodingFallback(lrcFile)).trim();
        if (lrcText) {
          const now = Date.now();
          await db.transaction("rw", [db.tracks, db.lyrics], async () => {
            await db.lyrics.put({ trackId, lrc: lrcText, updatedAt: now });
            await db.tracks.update(trackId, { hasLyrics: true, folderId });
          });
        }
      } else if (existing.folderId !== folderId) {
        await db.tracks.update(trackId, { folderId });
      }
      if (entry.relativePath) {
        const storedFile = await db.localFiles.get(trackId);
        if (storedFile && storedFile.relativePath !== entry.relativePath) {
          await db.localFiles.update(trackId, {
            relativePath: entry.relativePath,
            updatedAt: Date.now(),
          });
        }
      }
      continue;
    }

    const externalLrc = lrcFile ? await readTextWithEncodingFallback(lrcFile) : undefined;
    const parsed = await parseLocalAudioFile(entry.file, externalLrc);
    const now = Date.now();
    const nextTrack: Track = {
      ...parsed.track,
      id: trackId,
      sourceId: trackId,
      folderId,
      liked: false,
      addedAt: now,
    };

    await db.transaction("rw", [db.tracks, db.covers, db.lyrics, db.localFiles], async () => {
      await db.tracks.put(nextTrack);

      if (parsed.coverBlob) {
        await db.covers.put({
          trackId,
          blob: parsed.coverBlob,
          mimeType: parsed.coverMimeType ?? "image/jpeg",
          updatedAt: now,
        });
      }

      if (parsed.lyricsText) {
        await db.lyrics.put({
          trackId,
          lrc: parsed.lyricsText,
          updatedAt: now,
        });
      }

      await db.localFiles.put({
        trackId,
        relativePath: entry.relativePath,
        fileHandle: entry.fileHandle,
        fileBlob: entry.fileHandle ? undefined : entry.file,
        mimeType: entry.file.type || "audio/mpeg",
        fileSize: entry.file.size,
        fileName: entry.file.name,
        updatedAt: now,
      });
    });

    existingById.set(trackId, nextTrack);
    addedTracks.push(nextTrack);
    addedCount += 1;
  }

  const removedCount = await pruneRemovedFolderTracks(folderId, existingTracks, seenTrackIds);
  const folderTrackCount = await db.tracks.where("folderId").equals(folderId).count();
  await db.localFolders.update(folderId, {
    trackCount: folderTrackCount,
    lastScannedAt: Date.now(),
  });

  return { addedCount, removedCount, totalCount: folderTrackCount, addedTracks };
}

export interface AutoScanState {
  /** Only true during user-initiated manual scans; silent background scans stay hidden. */
  manualScanning: boolean;
  pendingPermissionFolders: LocalFolderRecord[];
}

export interface AutoScanResult {
  status: "idle" | "busy" | "success" | "partial" | "error";
  addedCount: number;
  removedCount: number;
  scannedFolders: number;
  failedFolders: number;
  pendingPermissionCount: number;
  errorMessage?: string;
}

/**
 * Scans configured folders on startup and periodically during the app session,
 * incrementally importing any newly added files silently in the background.
 * Manual scans show a loading toast and always resolve with a success or error toast.
 */
export function useAutoScanLocalFolders() {
  const [state, setState] = useState<AutoScanState>({
    manualScanning: false,
    pendingPermissionFolders: [],
  });

  const runScan = useCallback(
    async (options: {
      requestPermissionIfNeeded: boolean;
      manual: boolean;
    }): Promise<AutoScanResult> => {
      if (scanRunning) {
        if (options.manual) toast.info("正在扫描本地文件夹，请稍后再试");
        return {
          status: "busy",
          addedCount: 0,
          removedCount: 0,
          scannedFolders: 0,
          failedFolders: 0,
          pendingPermissionCount: 0,
        };
      }

      const db = getEaseifyDb();
      if (!db) {
        const message = "本地数据库不可用";
        if (options.manual) {
          toast.error(message);
        }
        return {
          status: "error",
          addedCount: 0,
          removedCount: 0,
          scannedFolders: 0,
          failedFolders: 0,
          pendingPermissionCount: 0,
          errorMessage: message,
        };
      }

      scanRunning = true;
      let toastId: string | number | undefined;

      try {
        const allFolders = await db.localFolders.toArray();
        const tauriMode = isTauriRuntime();
        const nativeFolders = tauriMode
          ? allFolders.filter((folder): folder is LocalFolderRecord & { dirPath: string } =>
              Boolean(folder.dirPath),
            )
          : [];
        const handleFolders = allFolders.filter(
          (folder): folder is LocalFolderRecord & { dirHandle: FileSystemDirectoryHandle } =>
            Boolean(folder.dirHandle),
        );

        if (nativeFolders.length === 0 && handleFolders.length === 0) {
          setState({
            manualScanning: false,
            pendingPermissionFolders: [],
          });
          if (options.manual) {
            toast.info("暂无可自动扫描的本地文件夹");
          }
          return {
            status: "idle",
            addedCount: 0,
            removedCount: 0,
            scannedFolders: 0,
            failedFolders: 0,
            pendingPermissionCount: 0,
          };
        }

        if (options.manual) {
          toastId = toast.loading("正在扫描本地文件夹...");
          setState((prev) => ({
            ...prev,
            manualScanning: true,
          }));
        }

        let totalAdded = 0;
        let totalRemoved = 0;
        let scannedFolders = 0;
        let failedFolders = 0;
        let lastErrorMessage: string | undefined;
        const stillPending: LocalFolderRecord[] = [];
        const allAddedTracks: Track[] = [];

        for (const folder of nativeFolders) {
          try {
            const { addedCount, removedCount, addedTracks } =
              await syncNativeTauriFolderIncremental(folder.id, folder.dirPath);
            totalAdded += addedCount;
            totalRemoved += removedCount;
            allAddedTracks.push(...addedTracks);
            scannedFolders += 1;
          } catch (err) {
            failedFolders += 1;
            lastErrorMessage = err instanceof Error ? err.message : `无法访问「${folder.name}」`;
          }
        }

        for (const folder of handleFolders) {
          try {
            if (!options.requestPermissionIfNeeded) {
              const permission = await queryDirectoryReadPermission(folder.dirHandle);
              if (permission !== "granted") {
                stillPending.push(folder);
                continue;
              }
            }

            const entries = await scanDirectoryHandle(folder.dirHandle, {
              requestIfNeeded: options.requestPermissionIfNeeded,
            });

            if (!entries) {
              stillPending.push(folder);
              continue;
            }

            const { addedCount, removedCount, addedTracks } = await syncFolderIncremental(
              folder.id,
              entries,
            );
            totalAdded += addedCount;
            totalRemoved += removedCount;
            allAddedTracks.push(...addedTracks);
            scannedFolders += 1;
          } catch (err) {
            failedFolders += 1;
            lastErrorMessage = err instanceof Error ? err.message : `无法访问「${folder.name}」`;
          }
        }

        setState({
          manualScanning: false,
          pendingPermissionFolders: stillPending,
        });

        let status: AutoScanResult["status"] = "success";
        if (failedFolders > 0 && scannedFolders === 0) {
          status = "error";
        } else if (failedFolders > 0) {
          status = "partial";
        } else if (options.manual && stillPending.length > 0 && scannedFolders === 0) {
          status = "error";
          lastErrorMessage = "未获得文件夹读取权限，请授权后重试";
        }

        const hasChanges = totalAdded > 0 || totalRemoved > 0;
        const diffSummary = formatScanDiffSummary(totalAdded, totalRemoved);

        if (options.manual) {
          if (status === "error") {
            toast.error(lastErrorMessage ?? "扫描本地文件夹失败", { id: toastId });
          } else if (status === "partial") {
            toast.error(
              hasChanges
                ? `部分文件夹扫描失败（失败 ${failedFolders} 个，${diffSummary}）`
                : `部分文件夹扫描失败（${failedFolders} 个无法访问）`,
              { id: toastId },
            );
          } else if (stillPending.length > 0) {
            toast.warning(`扫描完成，另有 ${stillPending.length} 个文件夹需要授权`, {
              id: toastId,
            });
          } else {
            toast.success(`扫描完成，${diffSummary}`, { id: toastId });
          }
        } else if (failedFolders > 0) {
          toast.error(`自动扫描部分失败（${failedFolders} 个文件夹无法访问）`);
        } else if (hasChanges) {
          toast.success(`自动扫描完成，${diffSummary}`);
        }

        if (allAddedTracks.length > 0) {
          void scheduleAutoScrapeForTracks(allAddedTracks, { silent: !options.manual });
        }

        return {
          status,
          addedCount: totalAdded,
          removedCount: totalRemoved,
          scannedFolders,
          failedFolders,
          pendingPermissionCount: stillPending.length,
          errorMessage: lastErrorMessage,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : "扫描本地文件夹失败";
        setState((prev) => ({ ...prev, manualScanning: false }));
        if (options.manual) {
          toast.error(message, { id: toastId });
        } else {
          toast.error(`自动扫描失败：${message}`);
        }
        return {
          status: "error",
          addedCount: 0,
          removedCount: 0,
          scannedFolders: 0,
          failedFolders: 1,
          pendingPermissionCount: 0,
          errorMessage: message,
        };
      } finally {
        finishScan();
      }
    },
    [],
  );

  useEffect(
    () =>
      scheduleFolderScans(() => {
        void runScan({ requestPermissionIfNeeded: false, manual: false });
      }),
    [runScan],
  );

  const authorizeAndScan = useCallback(() => {
    return runScan({ requestPermissionIfNeeded: true, manual: true });
  }, [runScan]);

  return {
    ...state,
    authorizeAndScan,
    rescanAll: authorizeAndScan,
  };
}
