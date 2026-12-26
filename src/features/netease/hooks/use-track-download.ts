import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocalFolders, useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import {
  downloadQualityOptionsFor,
  lyricsOptions,
} from "@/features/netease/queries/netease-queries";
import {
  buildDownloadBaseName,
  buildDownloadFileName,
  buildDownloadPreviewPath,
  type DownloadPreferences,
  type NamingPresetId,
  readDownloadPreferences,
  resolveAlbumFolderName,
  resolveAudioExtension,
  saveDownloadPreferences,
} from "@/features/netease/utils/download-naming";
import { DownloadQualityError, validateDownload } from "../utils/validate-download";
import { embedLyricsIntoAudio } from "@/features/netease/utils/embed-lyrics";
import {
  DEFAULT_ONLINE_QUALITY_CHOICES,
  type OnlineQualityOption,
} from "@/features/player/hooks/use-quality-switcher";
import { getEaseifyDb, type LocalFolderRecord, type Track } from "@/lib/db/db";
import { type NeteaseAudioLevel, neteaseClient } from "@/lib/netease";
import {
  isTauriRuntime,
  pickNativeSavePath,
  saveFileInNativeFolder,
  writeNativeFileBytes,
} from "@/lib/tauri";
import { getDownloadableNeteaseId } from "./use-download-dialog";

export const DEFAULT_FOLDER_VALUE = "__default__";

const QUALITY_META: Record<NeteaseAudioLevel, Omit<OnlineQualityOption, "level" | "playable">> = {
  hires: { label: "Hi-Res", badge: "Hi-Res", tier: "hi-res" },
  lossless: { label: "无损", badge: "SQ", tier: "lossless" },
  exhigh: { label: "极高", badge: "HQ", tier: "hq" },
  standard: { label: "标准", badge: "STD", tier: "standard" },
};

export interface DownloadProgress {
  downloading: boolean;
  receivedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  error: string | null;
}

interface PermissionAwareDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function replaceFileExtension(filePath: string, nextExt: string): string {
  const dot = filePath.lastIndexOf(".");
  const slash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  if (dot > slash) {
    return `${filePath.slice(0, dot)}.${nextExt}`;
  }
  return `${filePath}.${nextExt}`;
}

async function writeFileToDirectoryHandle(
  handle: FileSystemDirectoryHandle,
  subDir: string | undefined,
  fileName: string,
  bytes: Uint8Array,
): Promise<boolean> {
  const permHandle = handle as PermissionAwareDirectoryHandle;
  let state: PermissionState = "granted";
  if (permHandle.queryPermission) {
    state = await permHandle.queryPermission({ mode: "readwrite" });
  }
  if (state !== "granted" && permHandle.requestPermission) {
    state = await permHandle.requestPermission({ mode: "readwrite" });
  }
  if (state !== "granted") return false;

  const targetDir = subDir ? await handle.getDirectoryHandle(subDir, { create: true }) : handle;
  const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    await writable.write(buffer);
  } finally {
    await writable.close();
  }
  return true;
}

async function readResponseWithProgress(
  response: Response,
  onProgress: (receivedBytes: number, totalBytes: number | null) => void,
): Promise<Uint8Array> {
  const contentLengthHeader = response.headers.get("content-length");
  const totalBytes =
    contentLengthHeader && Number.isFinite(Number(contentLengthHeader))
      ? Number(contentLengthHeader)
      : null;

  if (!response.body) {
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    onProgress(bytes.byteLength, bytes.byteLength);
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      onProgress(received, totalBytes);
    }
  }

  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export function useTrackDownload(track: Track | null, onComplete: () => void) {
  const neteaseId = getDownloadableNeteaseId(track);
  const { folders } = useLocalFolders();
  const { scanAfterDownload } = useLocalMusicImport();
  const session = useNeteaseSession();
  const { cookie } = session;
  const queryClient = useQueryClient();

  const [prefs, setPrefs] = useState<DownloadPreferences>(() => readDownloadPreferences());
  const [selectedLevel, setSelectedLevel] = useState<NeteaseAudioLevel>(prefs.quality);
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
    setSelectedLevel(latest.quality);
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

  const qualityOptions = useMemo<OnlineQualityOption[]>(() => {
    if (!neteaseId) return [];
    const list = qualitiesQuery.data;
    if (list && list.length > 0) {
      return list.map((item) => ({
        level: item.level,
        ...QUALITY_META[item.level],
        playable: item.downloadable === true,
      }));
    }
    if (qualitiesQuery.isPending) return [];
    return DEFAULT_ONLINE_QUALITY_CHOICES.map((item) => ({ ...item, playable: false }));
  }, [neteaseId, qualitiesQuery.data, qualitiesQuery.isPending]);

  useEffect(() => {
    if (qualityOptions.length === 0) return;
    const currentValid = qualityOptions.find(
      (item) => item.level === selectedLevel && item.playable,
    );
    if (currentValid) return;

    const preferredPlayable = qualityOptions.find(
      (item) => item.level === prefs.quality && item.playable,
    );
    const highestPlayable = qualityOptions.find((item) => item.playable);
    if (preferredPlayable) {
      setSelectedLevel(preferredPlayable.level);
    } else if (highestPlayable) {
      setSelectedLevel(highestPlayable.level);
    }
  }, [qualityOptions, selectedLevel, prefs.quality]);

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
      setSelectedLevel(level);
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

  const setCreateAlbumFolder = useCallback(
    (createAlbumFolder: boolean) => {
      updatePrefs({ createAlbumFolder });
    },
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
    });
    return buildDownloadPreviewPath(fileName, {
      folderName: selectedFolder?.name,
      album: track.album,
      createAlbumFolder: Boolean(selectedFolder && prefs.createAlbumFolder),
    });
  }, [
    track,
    prefs.namingPreset,
    prefs.customTemplate,
    prefs.createAlbumFolder,
    selectedLevel,
    selectedFolder,
  ]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setProgress((prev) => ({ ...prev, downloading: false }));
  }, []);

  const canDownload =
    !qualitiesQuery.isFetching &&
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
              item.level === selectedLevel ? { ...item, downloadable: false } : item,
            ),
          { updatedAt: qualitiesQuery.dataUpdatedAt },
        );
      };
      const response = await neteaseClient.downloadTrack(neteaseId, {
        level: selectedLevel,
        cookie: cookie || undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        if (response.status === 404 && body?.error) disableLevel();
        throw new Error(body?.error || "无法获取该音质的下载地址");
      }

      const extension = resolveAudioExtension(
        response.headers.get("x-easeify-format"),
        response.headers.get("content-type"),
        selectedLevel,
      );

      const baseName = buildDownloadBaseName(track, {
        preset: prefs.namingPreset,
        customTemplate: prefs.customTemplate,
        level: selectedLevel,
      });
      const fileName = buildDownloadFileName(track, {
        preset: prefs.namingPreset,
        customTemplate: prefs.customTemplate,
        level: selectedLevel,
        extension,
      });

      const bytes = await readResponseWithProgress(response, (receivedBytes, totalBytes) => {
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
      });

      try {
        validateDownload(bytes, selectedLevel, Number(response.headers.get("content-length")));
      } catch (error) {
        if (error instanceof DownloadQualityError) disableLevel();
        throw error;
      }
      let lyricsText: string | null = null;
      if (prefs.embedLyrics || prefs.includeLyrics) {
        const cached = await getEaseifyDb()?.lyrics.get(track.id);
        if (cached?.lrc) {
          lyricsText = cached.lrc;
        } else {
          const fetched = await queryClient
            .fetchQuery(lyricsOptions(neteaseId, session))
            .catch(() => null);
          lyricsText = fetched?.lrc ?? null;
        }
      }

      const { bytes: finalBytes, embedded: lyricsEmbedded } = embedLyricsIntoAudio(
        bytes,
        extension,
        prefs.embedLyrics ? (lyricsText ?? "") : "",
        track,
      );

      const lrcBytes =
        prefs.includeLyrics && lyricsText ? new TextEncoder().encode(lyricsText) : null;
      const subDir =
        selectedFolder && prefs.createAlbumFolder ? resolveAlbumFolderName(track.album) : undefined;

      let saved = false;
      let savedLabel = fileName;

      // 1. Write directly into configured local folder (Tauri dirPath)
      if (selectedFolder?.dirPath && isTauriRuntime()) {
        await saveFileInNativeFolder({
          dirPath: selectedFolder.dirPath,
          subDir,
          fileName,
          bytes: finalBytes,
        });
        if (lrcBytes) {
          await saveFileInNativeFolder({
            dirPath: selectedFolder.dirPath,
            subDir,
            fileName: `${baseName}.lrc`,
            bytes: lrcBytes,
          }).catch(() => undefined);
        }
        saved = true;
        savedLabel = subDir
          ? `${selectedFolder.name}/${subDir}/${fileName}`
          : `${selectedFolder.name}/${fileName}`;
      }

      // 2. Write directly into configured local folder (Web File System Access API)
      if (!saved && selectedFolder?.dirHandle) {
        try {
          const ok = await writeFileToDirectoryHandle(
            selectedFolder.dirHandle,
            subDir,
            fileName,
            finalBytes,
          );
          if (ok) {
            if (lrcBytes) {
              await writeFileToDirectoryHandle(
                selectedFolder.dirHandle,
                subDir,
                `${baseName}.lrc`,
                lrcBytes,
              ).catch(() => undefined);
            }
            saved = true;
            savedLabel = subDir
              ? `${selectedFolder.name}/${subDir}/${fileName}`
              : `${selectedFolder.name}/${fileName}`;
          }
        } catch {
          // Fall back below when directory handle write permission is denied.
        }
      }

      if (saved && selectedFolder) scanAfterDownload(selectedFolder);

      // 3. Tauri native "Save As" dialog when using default location
      if (!saved && isTauriRuntime()) {
        const chosenPath = await pickNativeSavePath(fileName, extension);
        if (!chosenPath) {
          setProgress((prev) => ({ ...prev, downloading: false }));
          return;
        }
        try {
          await writeNativeFileBytes(chosenPath, finalBytes);
          if (lrcBytes) {
            const lrcPath = replaceFileExtension(chosenPath, "lrc");
            await writeNativeFileBytes(lrcPath, lrcBytes).catch(() => undefined);
          }
          saved = true;
        } catch {
          // Fall back to browser download if native fs scope rejects the chosen path.
        }
      }

      // 4. Browser download fallback
      if (!saved) {
        const arrayBuffer = new ArrayBuffer(finalBytes.byteLength);
        new Uint8Array(arrayBuffer).set(finalBytes);
        const audioBlob = new Blob([arrayBuffer], {
          type: response.headers.get("content-type") || "application/octet-stream",
        });
        triggerBrowserDownload(audioBlob, fileName);

        if (prefs.includeLyrics && lyricsText) {
          const lrcBlob = new Blob([lyricsText], { type: "text/plain;charset=utf-8" });
          triggerBrowserDownload(lrcBlob, `${baseName}.lrc`);
        }
      }

      const suffix = lyricsEmbedded ? "（已嵌入歌词）" : "";
      toast.success(`下载完成「${savedLabel}」${suffix}`);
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
    cookie,
    queryClient,
    session,
    prefs.namingPreset,
    prefs.customTemplate,
    prefs.createAlbumFolder,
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
    qualitiesLoading: Boolean(neteaseId && (qualitiesQuery.isPending || qualitiesQuery.isFetching)),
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
    setCreateAlbumFolder,
    setEmbedLyrics,
    setIncludeLyrics,
    startDownload,
    cancel,
  };
}
