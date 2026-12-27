import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocalFolders, useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { getDownloadableNeteaseId } from "@/features/netease/hooks/use-download-dialog";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import { DEFAULT_FOLDER_VALUE } from "@/features/netease/hooks/use-track-download";
import { downloadQualityOptionsFor } from "@/features/netease/queries/netease-queries";
import {
  buildDownloadFileName,
  buildDownloadPreviewPath,
  type DownloadPreferences,
  downloadSubdirectory,
  type FolderMode,
  type NamingPresetId,
  readDownloadPreferences,
  saveDownloadPreferences,
} from "@/features/netease/utils/download-naming";
import {
  downloadAndSaveTrack,
  ensureDirectoryWritePermission,
  filterBatchDownloadableTracks,
  resolveBatchDownloadQuality,
} from "@/features/netease/utils/download-track-file";
import { DownloadQualityError } from "@/features/netease/utils/validate-download";
import type { LocalFolderRecord, Track } from "@/lib/db/db";
import type { NeteaseAudioLevel } from "@/lib/netease";
import { isTauriRuntime, pickNativeDirectory } from "@/lib/tauri";

export interface BatchFailedItem {
  track: Track;
  reason: string;
}

export interface BatchDownloadProgress {
  downloading: boolean;
  finished: boolean;
  cancelled: boolean;
  total: number;
  completed: number;
  succeeded: number;
  failed: BatchFailedItem[];
  currentTrack: Track | null;
  currentReceivedBytes: number;
  currentTotalBytes: number | null;
  currentPercent: number | null;
}

const INITIAL_PROGRESS: BatchDownloadProgress = {
  downloading: false,
  finished: false,
  cancelled: false,
  total: 0,
  completed: 0,
  succeeded: 0,
  failed: [],
  currentTrack: null,
  currentReceivedBytes: 0,
  currentTotalBytes: null,
  currentPercent: null,
};

export function useBatchDownload({
  open,
  tracks,
  playlistPath,
  onComplete,
}: {
  open: boolean;
  tracks: Track[];
  playlistPath?: readonly string[];
  onComplete: () => void;
}) {
  const { folders } = useLocalFolders();
  const { scanAfterDownload } = useLocalMusicImport();
  const session = useNeteaseSession();
  const queryClient = useQueryClient();

  const [prefs, setPrefs] = useState<DownloadPreferences>(() => readDownloadPreferences());
  const [progress, setProgress] = useState<BatchDownloadProgress>(INITIAL_PROGRESS);
  const abortRef = useRef<AbortController | null>(null);

  const { downloadable: downloadableTracks, skippedLocalCount } = useMemo(
    () => filterBatchDownloadableTracks(tracks),
    [tracks],
  );

  useEffect(() => {
    if (!open) return;
    setPrefs(readDownloadPreferences());
    setProgress(INITIAL_PROGRESS);
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selectableFolders = useMemo<LocalFolderRecord[]>(
    () =>
      folders.filter((folder) =>
        isTauriRuntime()
          ? Boolean(folder.dirPath || folder.dirHandle)
          : Boolean(folder.dirHandle || folder.dirPath),
      ),
    [folders],
  );

  const selectedFolder = useMemo<LocalFolderRecord | null>(() => {
    if (prefs.folderId === DEFAULT_FOLDER_VALUE) return null;
    if (prefs.folderId) {
      const matched = selectableFolders.find((item) => item.id === prefs.folderId);
      if (matched) return matched;
    }
    return selectableFolders[0] ?? null;
  }, [prefs.folderId, selectableFolders]);

  const selectedFolderValue = selectedFolder ? selectedFolder.id : DEFAULT_FOLDER_VALUE;
  const hasPlaylistPath = Boolean(playlistPath?.length);
  const folderMode: FolderMode =
    !selectedFolder || (prefs.folderMode === "playlist" && !hasPlaylistPath)
      ? "none"
      : prefs.folderMode;

  const updatePrefs = useCallback((patch: Partial<DownloadPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDownloadPreferences(next);
      return next;
    });
  }, []);

  const selectQuality = useCallback(
    (quality: NeteaseAudioLevel) => updatePrefs({ quality }),
    [updatePrefs],
  );
  const selectNamingPreset = useCallback(
    (namingPreset: NamingPresetId) => updatePrefs({ namingPreset }),
    [updatePrefs],
  );
  const setCustomTemplate = useCallback(
    (customTemplate: string) => updatePrefs({ customTemplate }),
    [updatePrefs],
  );
  const selectFolder = useCallback((folderId: string) => updatePrefs({ folderId }), [updatePrefs]);
  const setFolderMode = useCallback(
    (nextMode: FolderMode) => updatePrefs({ folderMode: nextMode }),
    [updatePrefs],
  );
  const setEmbedLyrics = useCallback(
    (embedLyrics: boolean) => updatePrefs({ embedLyrics }),
    [updatePrefs],
  );
  const setIncludeLyrics = useCallback(
    (includeLyrics: boolean) => updatePrefs({ includeLyrics }),
    [updatePrefs],
  );

  const previewPath = useMemo(() => {
    const sample = downloadableTracks[0];
    if (!sample) return "";
    const fileName = buildDownloadFileName(sample, {
      preset: prefs.namingPreset,
      customTemplate: prefs.customTemplate,
      level: prefs.quality,
    });
    const subDir = downloadSubdirectory(folderMode, {
      artists: sample.artists,
      album: sample.album,
      playlistPath,
    });
    return buildDownloadPreviewPath(fileName, {
      folderName: selectedFolder?.name,
      subDir,
    });
  }, [
    downloadableTracks,
    prefs.namingPreset,
    prefs.customTemplate,
    prefs.quality,
    folderMode,
    playlistPath,
    selectedFolder,
  ]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const runBatch = useCallback(
    async (queue: Track[]) => {
      if (queue.length === 0 || progress.downloading) return;

      let targetDirPath = selectedFolder?.dirPath;
      let targetFolderName = selectedFolder?.name;
      let targetDirHandle = selectedFolder?.dirHandle;

      // Prompt once for a destination directory in Tauri when using "default location".
      if (!selectedFolder && isTauriRuntime()) {
        const picked = await pickNativeDirectory();
        if (!picked) return;
        targetDirPath = picked.path;
        targetFolderName = picked.name;
      } else if (targetDirHandle && !targetDirPath) {
        const granted = await ensureDirectoryWritePermission(targetDirHandle).catch(() => false);
        if (!granted) targetDirHandle = undefined;
      }

      const controller = new AbortController();
      abortRef.current = controller;

      setProgress({
        downloading: true,
        finished: false,
        cancelled: false,
        total: queue.length,
        completed: 0,
        succeeded: 0,
        failed: [],
        currentTrack: queue[0] ?? null,
        currentReceivedBytes: 0,
        currentTotalBytes: null,
        currentPercent: 0,
      });

      let succeeded = 0;
      let savedAnyToSelectedFolder = false;
      const failedItems: BatchFailedItem[] = [];

      try {
        for (let index = 0; index < queue.length; index += 1) {
          if (controller.signal.aborted) break;

          const track = queue[index];
          const neteaseId = getDownloadableNeteaseId(track);

          setProgress((prev) => ({
            ...prev,
            currentTrack: track,
            currentReceivedBytes: 0,
            currentTotalBytes: null,
            currentPercent: 0,
          }));

          if (!neteaseId) {
            failedItems.push({ track, reason: "该歌曲暂不支持在线下载" });
            setProgress((prev) => ({
              ...prev,
              completed: index + 1,
              failed: [...failedItems],
            }));
            continue;
          }

          try {
            const qualities = await queryClient.fetchQuery(
              downloadQualityOptionsFor(neteaseId, session),
            );
            if (controller.signal.aborted) break;

            const excludedLevels = new Set<NeteaseAudioLevel>();
            let downloaded = false;
            let lastError: unknown = null;

            for (let attempt = 0; attempt < 2; attempt += 1) {
              const chosen = resolveBatchDownloadQuality(qualities, prefs.quality, excludedLevels);
              if (!chosen) {
                throw new Error(
                  lastError instanceof Error ? lastError.message : "暂无可下载的音质",
                );
              }

              const subDir = downloadSubdirectory(folderMode, {
                artists: track.artists,
                album: track.album,
                playlistPath,
              });

              try {
                const result = await downloadAndSaveTrack({
                  track,
                  neteaseId,
                  level: chosen.level,
                  isCloud: Boolean(chosen.cloudFile),
                  session,
                  queryClient,
                  namingPreset: prefs.namingPreset,
                  customTemplate: prefs.customTemplate,
                  embedLyrics: prefs.embedLyrics,
                  includeLyrics: prefs.includeLyrics,
                  subDir,
                  targetFolderName,
                  targetDirPath,
                  targetDirHandle,
                  allowNativeSaveDialog: false,
                  signal: controller.signal,
                  onProgress: (receivedBytes, totalBytes) => {
                    setProgress((prev) => ({
                      ...prev,
                      currentReceivedBytes: receivedBytes,
                      currentTotalBytes: totalBytes,
                      currentPercent:
                        totalBytes && totalBytes > 0
                          ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100))
                          : null,
                    }));
                  },
                });
                if (result.savedToFolder && selectedFolder) {
                  savedAnyToSelectedFolder = true;
                }
                downloaded = true;
                break;
              } catch (error) {
                if (controller.signal.aborted) throw error;
                lastError = error;
                if (error instanceof DownloadQualityError) {
                  excludedLevels.add(chosen.level);
                  continue;
                }
                throw error;
              }
            }

            if (downloaded) {
              succeeded += 1;
            }
          } catch (error) {
            if (controller.signal.aborted) break;
            const reason = error instanceof Error ? error.message : "下载失败";
            failedItems.push({ track, reason });
          }

          setProgress((prev) => ({
            ...prev,
            completed: index + 1,
            succeeded,
            failed: [...failedItems],
          }));
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }

        if (savedAnyToSelectedFolder && selectedFolder) {
          scanAfterDownload(selectedFolder);
        }

        const wasCancelled = controller.signal.aborted;
        setProgress((prev) => ({
          ...prev,
          downloading: false,
          finished: true,
          cancelled: wasCancelled,
          succeeded,
          failed: [...failedItems],
          currentTrack: null,
        }));

        if (wasCancelled) {
          toast.info(`已取消批量下载（已完成 ${succeeded}/${queue.length} 首）`);
        } else if (failedItems.length === 0) {
          toast.success(`批量下载完成，共 ${succeeded} 首`);
          onComplete();
        } else if (succeeded > 0) {
          toast.warning(`批量下载完成：成功 ${succeeded} 首，失败 ${failedItems.length} 首`);
        } else {
          toast.error(`批量下载失败（共 ${failedItems.length} 首）`);
        }
      }
    },
    [
      progress.downloading,
      selectedFolder,
      queryClient,
      session,
      prefs.quality,
      prefs.namingPreset,
      prefs.customTemplate,
      prefs.embedLyrics,
      prefs.includeLyrics,
      folderMode,
      playlistPath,
      scanAfterDownload,
      onComplete,
    ],
  );

  const startDownload = useCallback(() => {
    void runBatch(downloadableTracks);
  }, [runBatch, downloadableTracks]);

  const retryFailed = useCallback(() => {
    const failedTracks = progress.failed.map((item) => item.track);
    void runBatch(failedTracks);
  }, [runBatch, progress.failed]);

  return {
    prefs,
    folders: selectableFolders,
    selectedFolder,
    selectedFolderValue,
    folderMode,
    hasPlaylistPath,
    downloadableCount: downloadableTracks.length,
    skippedLocalCount,
    previewPath,
    progress,
    selectQuality,
    selectNamingPreset,
    setCustomTemplate,
    selectFolder,
    setFolderMode,
    setEmbedLyrics,
    setIncludeLyrics,
    startDownload,
    retryFailed,
    cancel,
  };
}
