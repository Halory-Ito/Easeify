import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocalFolders, useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import {
  downloadQualityOptionsFor,
  qualityOptionsFor,
} from "@/features/netease/queries/netease-queries";
import {
  buildDownloadFileName,
  buildDownloadPreviewPath,
  type DownloadPreferences,
  type NamingPresetId,
  readDownloadPreferences,
  downloadSubdirectory,
  type FolderMode,
  saveDownloadPreferences,
} from "@/features/netease/utils/download-naming";
import { downloadAndSaveTrack } from "@/features/netease/utils/download-track-file";
import { playbackQualityChoices, preferredQuality } from "@/features/netease/utils/audio-levels";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { useAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";
import { getEaseifyDb, type LocalFolderRecord, type Track } from "@/lib/db/db";
import type { NeteaseAudioLevel } from "@/lib/netease";
import { isTauriRuntime } from "@/lib/tauri";
import { useLiveQuery } from "dexie-react-hooks";
import { getFolderBreadcrumbs } from "@/features/library/utils/folder-tree";
import { useDownloadDialogStore, getDownloadableNeteaseId } from "./use-download-dialog";

export const DEFAULT_FOLDER_VALUE = "__default__";

export interface DownloadProgress {
  downloading: boolean;
  receivedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  error: string | null;
}

export function useTrackDownload(track: Track | null, onComplete: () => void) {
  const neteaseId = getDownloadableNeteaseId(track);
  const { folders } = useLocalFolders();
  const { scanAfterDownload } = useLocalMusicImport();
  const session = useNeteaseSession();
  const queryClient = useQueryClient();

  const [prefs, setPrefs] = useState<DownloadPreferences>(() => readDownloadPreferences());
  const [manualLevel, setManualLevel] = useState<NeteaseAudioLevel | null>(null);
  const { settings } = useAudioSourceSettings();
  const activeLevel = usePlayerStore((state) => {
    const current = selectCurrentTrack(state);
    return current?.source === "netease" && current.sourceId === neteaseId
      ? state.activeOnlineLevel
      : null;
  });
  const [progress, setProgress] = useState<DownloadProgress>({
    downloading: false,
    receivedBytes: 0,
    totalBytes: null,
    percent: null,
    error: null,
  });

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!track) return;
    const latest = readDownloadPreferences();
    setPrefs(latest);
    setManualLevel(null);
    setProgress({
      downloading: false,
      receivedBytes: 0,
      totalBytes: null,
      percent: null,
      error: null,
    });
  }, [track]);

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

  const qualitiesQuery = useQuery(downloadQualityOptionsFor(neteaseId ?? "", session));

  const playbackQuery = useQuery(qualityOptionsFor(neteaseId ?? "", session));
  const cloud = qualitiesQuery.data?.find((item) => item.cloudFile && item.downloadable)?.cloudFile;
  const qualityOptions = useMemo(() => {
    if (!neteaseId) return [];
    const options = playbackQualityChoices(playbackQuery.data, activeLevel);
    // A private upload can exist without a corresponding catalog stream.
    const upload = options.find((item) => item.level === cloud?.level);
    if (upload) upload.playable = true;
    return options;
  }, [neteaseId, playbackQuery.data, activeLevel, cloud]);
  const defaultLevel = preferredQuality(qualityOptions, activeLevel, settings.quality);
  const selectedLevel =
    qualityOptions.find((item) => item.level === manualLevel && item.playable)?.level ??
    defaultLevel ??
    prefs.quality;
  const cloudFile = cloud?.level === selectedLevel ? cloud : undefined;
  const qualitiesLoading = Boolean(
    neteaseId && (qualitiesQuery.isPending || (!activeLevel && playbackQuery.isPending)),
  );

  const updatePrefs = useCallback((patch: Partial<DownloadPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDownloadPreferences(next);
      return next;
    });
  }, []);

  const selectQuality = useCallback(
    (level: NeteaseAudioLevel) => {
      setProgress((prev) => ({ ...prev, error: null }));
      setManualLevel(level);
      updatePrefs({ quality: level });
    },
    [updatePrefs],
  );

  const selectNamingPreset = useCallback(
    (namingPreset: NamingPresetId) => {
      updatePrefs({ namingPreset });
    },
    [updatePrefs],
  );

  const setCustomTemplate = useCallback(
    (customTemplate: string) => {
      updatePrefs({ customTemplate });
    },
    [updatePrefs],
  );

  const selectFolder = useCallback(
    (folderId: string) => {
      updatePrefs({ folderId });
    },
    [updatePrefs],
  );

  const playlistId = useDownloadDialogStore((state) => state.playlistId);
  const source = useLiveQuery(async () => {
    if (!playlistId) return null;
    const db = getEaseifyDb();
    if (!db) return { id: playlistId, path: undefined };
    const playlist = await db.playlists.get(playlistId);
    if (!playlist) return { id: playlistId, path: undefined };
    const folders = playlist.folderId ? await db.playlistFolders.toArray() : [];
    return {
      id: playlistId,
      path: [
        ...getFolderBreadcrumbs(folders, playlist.folderId).map((folder) => folder.name),
        playlist.name,
      ],
    };
  }, [playlistId]);
  const playlistPath = source && source.id === playlistId ? source.path : undefined;
  const folderMode =
    !selectedFolder || (prefs.folderMode === "playlist" && !playlistPath)
      ? "none"
      : prefs.folderMode;
  const subDir = downloadSubdirectory(folderMode, {
    artists: track?.artists,
    album: track?.album,
    playlistPath,
  });
  const setFolderMode = useCallback(
    (folderMode: FolderMode) => updatePrefs({ folderMode }),
    [updatePrefs],
  );

  const setEmbedLyrics = useCallback(
    (embedLyrics: boolean) => {
      updatePrefs({ embedLyrics });
    },
    [updatePrefs],
  );

  const setIncludeLyrics = useCallback(
    (includeLyrics: boolean) => {
      updatePrefs({ includeLyrics });
    },
    [updatePrefs],
  );

  const previewPath = useMemo(() => {
    if (!track) return "";
    const fileName = buildDownloadFileName(track, {
      preset: prefs.namingPreset,
      customTemplate: prefs.customTemplate,
      level: selectedLevel,
      extension: cloudFile?.format,
    });
    return buildDownloadPreviewPath(fileName, {
      folderName: selectedFolder?.name,
      subDir,
    });
  }, [
    track,
    prefs.namingPreset,
    prefs.customTemplate,
    subDir,
    selectedLevel,
    cloudFile,
    selectedFolder,
  ]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setProgress((prev) => ({ ...prev, downloading: false }));
  }, []);

  const canDownload =
    !(
      selectedFolder &&
      playlistId &&
      prefs.folderMode === "playlist" &&
      source?.id !== playlistId
    ) &&
    !qualitiesLoading &&
    Boolean(
      qualitiesQuery.data?.some((item) => item.level === selectedLevel && item.downloadable),
    ) &&
    qualityOptions.some((item) => item.level === selectedLevel && item.playable);
  const startDownload = useCallback(async () => {
    if (!track || !neteaseId || !canDownload || progress.downloading) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({
      downloading: true,
      receivedBytes: 0,
      totalBytes: null,
      percent: 0,
      error: null,
    });

    try {
      const disableLevel = () => {
        queryClient.setQueryData(
          downloadQualityOptionsFor(neteaseId, session).queryKey,
          (options) =>
            options?.map((item) =>
              item.level === selectedLevel && Boolean(item.cloudFile) === Boolean(cloudFile)
                ? { ...item, downloadable: false }
                : item,
            ),
          { updatedAt: qualitiesQuery.dataUpdatedAt },
        );
      };
      const result = await downloadAndSaveTrack({
        track,
        neteaseId,
        level: selectedLevel,
        isCloud: Boolean(cloudFile),
        session,
        queryClient,
        namingPreset: prefs.namingPreset,
        customTemplate: prefs.customTemplate,
        embedLyrics: prefs.embedLyrics,
        includeLyrics: prefs.includeLyrics,
        subDir,
        targetFolderName: selectedFolder?.name,
        targetDirPath: selectedFolder?.dirPath,
        targetDirHandle: selectedFolder?.dirHandle,
        allowNativeSaveDialog: true,
        signal: controller.signal,
        onProgress: (receivedBytes, totalBytes) => {
          setProgress({
            downloading: true,
            receivedBytes,
            totalBytes,
            percent:
              totalBytes && totalBytes > 0
                ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100))
                : null,
            error: null,
          });
        },
        onDisableLevel: disableLevel,
      });

      if (result.cancelled) {
        setProgress((prev) => ({ ...prev, downloading: false }));
        return;
      }

      if (result.savedToFolder && selectedFolder) scanAfterDownload(selectedFolder);

      const suffix = result.lyricsEmbedded ? "（已嵌入歌词）" : "";
      toast.success(`下载完成「${result.savedLabel}」${suffix}`);
      onComplete();
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : "下载失败，请稍后重试";
      setProgress((prev) => ({ ...prev, downloading: false, error: message }));
      toast.error(message);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [
    track,
    neteaseId,
    progress.downloading,
    canDownload,
    qualitiesQuery.dataUpdatedAt,
    selectedLevel,
    cloudFile,
    queryClient,
    session,
    prefs.namingPreset,
    prefs.customTemplate,
    subDir,
    prefs.embedLyrics,
    prefs.includeLyrics,
    selectedFolder,
    scanAfterDownload,
    onComplete,
  ]);

  const hasPlayableQuality = qualityOptions.some((item) => item.playable);

  return {
    prefs,
    selectedLevel,
    qualityOptions,
    qualitiesLoading,
    hasPlayableQuality,
    canDownload,
    folders: selectableFolders,
    selectedFolder,
    selectedFolderValue,
    previewPath,
    progress,
    selectQuality,
    selectNamingPreset,
    setCustomTemplate,
    selectFolder,
    setFolderMode,
    folderMode,
    hasPlaylistPath: Boolean(playlistPath),
    setEmbedLyrics,
    setIncludeLyrics,
    startDownload,
    cancel,
  };
}
