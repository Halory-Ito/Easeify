import type { QueryClient } from "@tanstack/react-query";
import { getDownloadableNeteaseId } from "@/features/netease/hooks/use-download-dialog";
import { lyricsOptions } from "@/features/netease/queries/netease-queries";
import {
  buildDownloadBaseName,
  buildDownloadFileName,
  type NamingPresetId,
  resolveAudioExtension,
} from "@/features/netease/utils/download-naming";
import { embedLyricsIntoAudio } from "@/features/netease/utils/embed-lyrics";
import { DownloadQualityError, validateDownload } from "@/features/netease/utils/validate-download";
import { getEaseifyDb, type Track } from "@/lib/db/db";
import {
  NETEASE_AUDIO_LEVELS,
  type NeteaseAudioLevel,
  type NeteaseTrackQualityOption,
  neteaseClient,
} from "@/lib/netease";
import {
  isTauriRuntime,
  pickNativeSavePath,
  saveFileInNativeFolder,
  writeNativeFileBytes,
} from "@/lib/tauri";

interface PermissionAwareDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function replaceFileExtension(filePath: string, nextExt: string): string {
  const dot = filePath.lastIndexOf(".");
  const slash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  if (dot > slash) {
    return `${filePath.slice(0, dot)}.${nextExt}`;
  }
  return `${filePath}.${nextExt}`;
}

export async function ensureDirectoryWritePermission(
  handle: FileSystemDirectoryHandle,
): Promise<boolean> {
  const permHandle = handle as PermissionAwareDirectoryHandle;
  let state: PermissionState = "granted";
  if (permHandle.queryPermission) {
    state = await permHandle.queryPermission({ mode: "readwrite" });
  }
  if (state !== "granted" && permHandle.requestPermission) {
    state = await permHandle.requestPermission({ mode: "readwrite" });
  }
  return state === "granted";
}

export async function writeFileToDirectoryHandle(
  handle: FileSystemDirectoryHandle,
  subDir: string | undefined,
  fileName: string,
  bytes: Uint8Array,
): Promise<boolean> {
  if (!(await ensureDirectoryWritePermission(handle))) return false;

  let targetDir = handle;
  for (const segment of subDir?.split("/") ?? []) {
    targetDir = await targetDir.getDirectoryHandle(segment, { create: true });
  }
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

export async function readResponseWithProgress(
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

/**
 * Picks the best downloadable quality for a track given a preferred ceiling:
 * 1. Exact preferred level if downloadable.
 * 2. Highest downloadable level below preferred.
 * 3. Lowest downloadable level above preferred (e.g. cloud FLAC when preferring MP3).
 */
export function resolveBatchDownloadQuality(
  options: readonly NeteaseTrackQualityOption[] | undefined,
  preferred: NeteaseAudioLevel,
  excludedLevels?: ReadonlySet<NeteaseAudioLevel>,
): NeteaseTrackQualityOption | null {
  const downloadable = (options ?? []).filter(
    (item) => item.downloadable && !excludedLevels?.has(item.level),
  );
  if (downloadable.length === 0) return null;

  const exact = downloadable.find((item) => item.level === preferred);
  if (exact) return exact;

  const preferredRank = NETEASE_AUDIO_LEVELS.indexOf(preferred);
  const lower = downloadable
    .filter((item) => NETEASE_AUDIO_LEVELS.indexOf(item.level) < preferredRank)
    .sort((a, b) => NETEASE_AUDIO_LEVELS.indexOf(b.level) - NETEASE_AUDIO_LEVELS.indexOf(a.level));
  if (lower.length > 0) return lower[0];

  const higher = downloadable
    .slice()
    .sort((a, b) => NETEASE_AUDIO_LEVELS.indexOf(a.level) - NETEASE_AUDIO_LEVELS.indexOf(b.level));
  return higher[0] ?? null;
}

export function filterBatchDownloadableTracks(tracks: readonly Track[]): {
  downloadable: Track[];
  skippedLocalCount: number;
} {
  const downloadable: Track[] = [];
  let skippedLocalCount = 0;

  for (const track of tracks) {
    if (track.source === "local") {
      skippedLocalCount += 1;
      continue;
    }
    if (getDownloadableNeteaseId(track)) {
      downloadable.push(track);
    }
  }

  return { downloadable, skippedLocalCount };
}

export interface DownloadAndSaveTrackParams {
  track: Track;
  neteaseId: string;
  level: NeteaseAudioLevel;
  isCloud: boolean;
  session: { cookie: string; sessionId: number | null };
  queryClient: QueryClient;
  namingPreset: NamingPresetId;
  customTemplate: string;
  embedLyrics: boolean;
  includeLyrics: boolean;
  subDir?: string;
  targetFolderName?: string;
  targetDirPath?: string;
  targetDirHandle?: FileSystemDirectoryHandle;
  allowNativeSaveDialog?: boolean;
  signal: AbortSignal;
  onProgress?: (receivedBytes: number, totalBytes: number | null) => void;
  onDisableLevel?: () => void;
}

export interface DownloadAndSaveTrackResult {
  savedToFolder: boolean;
  savedLabel: string;
  lyricsEmbedded: boolean;
  cancelled: boolean;
}

export async function downloadAndSaveTrack(
  params: DownloadAndSaveTrackParams,
): Promise<DownloadAndSaveTrackResult> {
  const {
    track,
    neteaseId,
    level,
    isCloud,
    session,
    queryClient,
    namingPreset,
    customTemplate,
    embedLyrics,
    includeLyrics,
    subDir,
    targetFolderName,
    targetDirPath,
    targetDirHandle,
    allowNativeSaveDialog = false,
    signal,
    onProgress,
    onDisableLevel,
  } = params;

  const response = await neteaseClient.downloadTrack(neteaseId, {
    level,
    cloud: isCloud,
    cookie: session.cookie || undefined,
    signal,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    if (response.status === 404 && body?.error) onDisableLevel?.();
    throw new Error(body?.error || "无法获取该音质的下载地址");
  }

  const extension = resolveAudioExtension(
    response.headers.get("x-easeify-format"),
    response.headers.get("content-type"),
    level,
  );

  const baseName = buildDownloadBaseName(track, {
    preset: namingPreset,
    customTemplate,
    level,
  });
  const fileName = buildDownloadFileName(track, {
    preset: namingPreset,
    customTemplate,
    level,
    extension,
  });

  const bytes = await readResponseWithProgress(response, (receivedBytes, totalBytes) => {
    onProgress?.(receivedBytes, totalBytes);
  });

  try {
    validateDownload(
      bytes,
      isCloud ? (extension === "flac" ? "lossless" : "cloud") : level,
      Number(response.headers.get("content-length")),
    );
  } catch (error) {
    if (error instanceof DownloadQualityError) onDisableLevel?.();
    throw error;
  }

  let lyricsText: string | null = null;
  if (embedLyrics || includeLyrics) {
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
    embedLyrics ? (lyricsText ?? "") : "",
    track,
  );

  const lrcBytes = includeLyrics && lyricsText ? new TextEncoder().encode(lyricsText) : null;
  let saved = false;
  let savedToFolder = false;
  let savedLabel = fileName;
  const folderPrefix = targetFolderName ? `${targetFolderName}/` : "";

  // 1. Write directly into configured local folder (Tauri dirPath)
  if (targetDirPath && isTauriRuntime()) {
    await saveFileInNativeFolder({
      dirPath: targetDirPath,
      subDir,
      fileName,
      bytes: finalBytes,
    });
    if (lrcBytes) {
      await saveFileInNativeFolder({
        dirPath: targetDirPath,
        subDir,
        fileName: `${baseName}.lrc`,
        bytes: lrcBytes,
      }).catch(() => undefined);
    }
    saved = true;
    savedToFolder = true;
    savedLabel = subDir ? `${folderPrefix}${subDir}/${fileName}` : `${folderPrefix}${fileName}`;
  }

  // 2. Write directly into configured local folder (Web File System Access API)
  if (!saved && targetDirHandle) {
    try {
      const ok = await writeFileToDirectoryHandle(targetDirHandle, subDir, fileName, finalBytes);
      if (ok) {
        if (lrcBytes) {
          await writeFileToDirectoryHandle(
            targetDirHandle,
            subDir,
            `${baseName}.lrc`,
            lrcBytes,
          ).catch(() => undefined);
        }
        saved = true;
        savedToFolder = true;
        savedLabel = subDir ? `${folderPrefix}${subDir}/${fileName}` : `${folderPrefix}${fileName}`;
      }
    } catch {
      // Fall back below when directory handle write permission is denied.
    }
  }

  // 3. Tauri native "Save As" dialog when using default location (single-track only)
  if (!saved && allowNativeSaveDialog && isTauriRuntime()) {
    const chosenPath = await pickNativeSavePath(fileName, extension);
    if (!chosenPath) {
      return {
        savedToFolder: false,
        savedLabel,
        lyricsEmbedded,
        cancelled: true,
      };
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

    if (includeLyrics && lyricsText) {
      const lrcBlob = new Blob([lyricsText], { type: "text/plain;charset=utf-8" });
      triggerBrowserDownload(lrcBlob, `${baseName}.lrc`);
    }
  }

  return {
    savedToFolder,
    savedLabel,
    lyricsEmbedded,
    cancelled: false,
  };
}
