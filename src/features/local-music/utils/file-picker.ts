import type { LocalFileRecord } from "@/lib/db/db";
import { isTauriRuntime, toNativeAssetUrl } from "@/lib/tauri";
import {
  isAudioFile,
  isLrcFile,
  type LocalFileEntry,
} from "@/features/local-music/utils/parse-audio-file";

interface WindowWithFilePickers extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
}

interface PermissionCapableHandle extends FileSystemFileHandle {
  queryPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
}

export function supportsFileSystemAccess(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as WindowWithFilePickers;
  return typeof win.showOpenFilePicker === "function";
}

export function supportsDirectoryPicker(): boolean {
  if (typeof window === "undefined") return false;
  if (window.self !== window.top) return false;
  const win = window as WindowWithFilePickers;
  return typeof win.showDirectoryPicker === "function";
}

export function isUserCancelError(err: unknown): boolean {
  if (!(err instanceof DOMException) || err.name !== "AbortError") {
    return false;
  }
  const msg = err.message.toLowerCase();
  // Embedded/automated Chromium (CDP `Page.setInterceptFileChooserDialog`) rejects
  // `showDirectoryPicker` with an AbortError that is NOT a user cancellation.
  if (msg.includes("intercepted") || msg.includes("filechooser")) {
    return false;
  }
  return true;
}

export async function pickLocalFilesWithHandle(): Promise<LocalFileEntry[] | null> {
  if (typeof window === "undefined") return null;
  const win = window as WindowWithFilePickers;
  if (!win.showOpenFilePicker) return null;

  const handles = await win.showOpenFilePicker({
    multiple: true,
    types: [
      {
        description: "本地音频与歌词文件",
        accept: {
          "audio/*": [".mp3", ".flac", ".wav", ".m4a", ".aac", ".ogg", ".opus", ".aiff", ".alac"],
          "text/plain": [".lrc"],
        },
      },
    ],
  });

  const entries: LocalFileEntry[] = [];
  for (const handle of handles) {
    const file = await handle.getFile();
    if (isAudioFile(file) || isLrcFile(file)) {
      entries.push({ file, fileHandle: handle, relativePath: file.name });
    }
  }
  return entries;
}

async function walkDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix: string,
  out: LocalFileEntry[],
): Promise<void> {
  const entries = (
    dirHandle as FileSystemDirectoryHandle & {
      values(): AsyncIterable<FileSystemFileHandle | FileSystemDirectoryHandle>;
    }
  ).values();
  for await (const handle of entries) {
    const nextPath = prefix ? `${prefix}/${handle.name}` : handle.name;
    try {
      if (handle.kind === "directory") {
        await walkDirectoryHandle(handle, nextPath, out);
      } else {
        const file = await handle.getFile();
        if (isAudioFile(file) || isLrcFile(file)) {
          out.push({ file, fileHandle: handle, relativePath: nextPath });
        }
      }
    } catch {
      // Skip unreadable/protected entries without aborting the entire directory scan
    }
  }
}

interface PermissionCapableDirHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
}

export async function pickLocalDirectoryHandle(): Promise<{
  dirHandle: FileSystemDirectoryHandle;
  name: string;
} | null> {
  if (typeof window === "undefined") return null;
  const win = window as WindowWithFilePickers;
  if (!win.showDirectoryPicker) return null;

  const dirHandle = await win.showDirectoryPicker({ mode: "read" });
  return { dirHandle, name: dirHandle.name };
}

export async function queryDirectoryReadPermission(
  dirHandle: FileSystemDirectoryHandle,
): Promise<PermissionState> {
  const permHandle = dirHandle as PermissionCapableDirHandle;
  if (!permHandle.queryPermission) return "granted";
  try {
    return await permHandle.queryPermission({ mode: "read" });
  } catch {
    return "denied";
  }
}

export async function scanDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  options?: { requestIfNeeded?: boolean },
): Promise<LocalFileEntry[] | null> {
  const requestIfNeeded = options?.requestIfNeeded ?? true;
  const permHandle = dirHandle as PermissionCapableDirHandle;
  if (permHandle.queryPermission) {
    let permission = await permHandle.queryPermission({ mode: "read" });
    if (permission !== "granted") {
      if (!requestIfNeeded || !permHandle.requestPermission) {
        return null;
      }
      permission = await permHandle.requestPermission({ mode: "read" });
    }
    if (permission !== "granted") {
      return null;
    }
  }
  const entries: LocalFileEntry[] = [];
  await walkDirectoryHandle(dirHandle, "", entries);
  return entries;
}

export async function pickLocalDirectoryWithHandle(): Promise<LocalFileEntry[] | null> {
  const picked = await pickLocalDirectoryHandle();
  if (!picked) return null;
  return scanDirectoryHandle(picked.dirHandle);
}

export function entriesFromFileList(fileList: FileList | File[]): LocalFileEntry[] {
  const entries: LocalFileEntry[] = [];
  for (const file of Array.from(fileList)) {
    if (isAudioFile(file) || isLrcFile(file)) {
      const relativePath =
        "webkitRelativePath" in file && typeof file.webkitRelativePath === "string"
          ? file.webkitRelativePath || file.name
          : file.name;
      entries.push({ file, relativePath });
    }
  }
  return entries;
}

function isFileEntry(entry: FileSystemEntry): entry is FileSystemFileEntry {
  return entry.isFile;
}

function isDirectoryEntry(entry: FileSystemEntry): entry is FileSystemDirectoryEntry {
  return entry.isDirectory;
}

async function readWebkitEntry(entry: FileSystemEntry, out: LocalFileEntry[]): Promise<void> {
  if (isFileEntry(entry)) {
    const file = await new Promise<File>((resolve, reject) => {
      entry.file(resolve, reject);
    });
    if (isAudioFile(file) || isLrcFile(file)) {
      out.push({ file, relativePath: entry.fullPath.replace(/^\//, "") || file.name });
    }
    return;
  }

  if (isDirectoryEntry(entry)) {
    const reader = entry.createReader();
    const readBatch = () =>
      new Promise<FileSystemEntry[]>((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });

    let batch = await readBatch();
    while (batch.length > 0) {
      for (const child of batch) {
        await readWebkitEntry(child, out);
      }
      batch = await readBatch();
    }
  }
}

export interface DroppedFolderResult {
  entries: LocalFileEntry[];
  dirHandle?: FileSystemDirectoryHandle;
  folderName?: string;
}

export async function extractDroppedFolder(
  dataTransfer: DataTransfer,
): Promise<DroppedFolderResult> {
  const items = Array.from(dataTransfer.items ?? []);
  for (const item of items) {
    const maybe = item as DataTransferItem & {
      getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
    };
    if (typeof maybe.getAsFileSystemHandle === "function") {
      try {
        const handle = await maybe.getAsFileSystemHandle();
        if (handle && handle.kind === "directory") {
          const dirHandle = handle as FileSystemDirectoryHandle;
          const entries = await scanDirectoryHandle(dirHandle, { requestIfNeeded: false });
          if (entries) {
            return { entries, dirHandle, folderName: dirHandle.name };
          }
        }
      } catch {
        // Fall through to standard webkitGetAsEntry extraction
      }
    }
  }

  const webkitEntries = items
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);
  const firstDir = webkitEntries.find(isDirectoryEntry);
  const entries = await extractEntriesFromDataTransfer(dataTransfer);
  return firstDir ? { entries, folderName: firstDir.name } : { entries };
}

export async function extractEntriesFromDataTransfer(
  dataTransfer: DataTransfer,
): Promise<LocalFileEntry[]> {
  const items = Array.from(dataTransfer.items ?? []);
  const webkitEntries = items
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (webkitEntries.length > 0) {
    const out: LocalFileEntry[] = [];
    for (const entry of webkitEntries) {
      await readWebkitEntry(entry, out);
    }
    return out;
  }

  return entriesFromFileList(dataTransfer.files);
}

export interface ResolvedLocalAudioSource {
  url: string;
  isObjectUrl: boolean;
}

/**
 * Resolves a playable URL from a persisted `LocalFileRecord`.
 * In Tauri desktop, streams directly from disk via `asset://`; in Web, resolves a Blob URL.
 */
export async function resolveLocalAudioSource(
  record: LocalFileRecord,
): Promise<ResolvedLocalAudioSource | null> {
  if (record.filePath && isTauriRuntime()) {
    const url = await toNativeAssetUrl(record.filePath);
    return { url, isObjectUrl: false };
  }

  if (record.fileHandle) {
    const handle = record.fileHandle as PermissionCapableHandle;
    if (handle.queryPermission && handle.requestPermission) {
      let permission = await handle.queryPermission({ mode: "read" });
      if (permission !== "granted") {
        permission = await handle.requestPermission({ mode: "read" });
      }
      if (permission !== "granted") {
        return null;
      }
    }
    const file = await handle.getFile();
    return { url: URL.createObjectURL(file), isObjectUrl: true };
  }

  if (record.fileBlob) {
    return { url: URL.createObjectURL(record.fileBlob), isObjectUrl: true };
  }

  return null;
}
