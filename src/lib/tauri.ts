export interface TauriScannedFile {
  path: string;
  name: string;
  relativePath: string;
  size: number;
  lastModifiedMs: number;
}

export interface LocalServerConfig {
  baseUrl: string;
  token: string;
}

let cachedLocalServerPromise: Promise<LocalServerConfig | null> | null = null;

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Returns the bundled local Node server endpoint when running in a packaged Tauri build.
 * Returns `null` in Web mode or `tauri dev` (where Vite dev server handles `/_serverFn/*`).
 */
export function getLocalServerConfig(): Promise<LocalServerConfig | null> {
  if (!isTauriRuntime()) {
    return Promise.resolve(null);
  }
  if (!cachedLocalServerPromise) {
    cachedLocalServerPromise = import("@tauri-apps/api/core")
      .then(({ invoke }) => invoke<LocalServerConfig | null>("get_local_server_config"))
      .catch(() => null);
  }
  return cachedLocalServerPromise;
}

export async function pickNativeDirectory(): Promise<{ path: string; name: string } | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "选择本地音乐文件夹",
  });
  if (typeof selected !== "string" || !selected) {
    return null;
  }
  const normalized = selected.replace(/[\\/]+$/, "");
  const segments = normalized.split(/[\\/]/);
  const name = segments[segments.length - 1] || normalized;
  return { path: selected, name };
}

export async function scanNativeMusicFolder(dirPath: string): Promise<TauriScannedFile[]> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<TauriScannedFile[]>("scan_music_folder", { dirPath });
}

export async function readNativeFileBytes(filePath: string): Promise<Uint8Array> {
  const { invoke } = await import("@tauri-apps/api/core");
  const buffer = await invoke<ArrayBuffer>("read_local_file_bytes", { filePath });
  return new Uint8Array(buffer);
}

export async function toNativeAssetUrl(filePath: string): Promise<string> {
  const { convertFileSrc } = await import("@tauri-apps/api/core");
  return convertFileSrc(filePath);
}

export async function listNativeSystemFonts(): Promise<string[]> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string[]>("list_system_fonts");
}

export async function revealNativeFileInFolder(filePath: string): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error("打开文件所在目录仅在桌面端应用中可用");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke<void>("reveal_in_folder", { filePath });
}

export async function minimizeNativeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeNativeWindow(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  await win.toggleMaximize();
  return win.isMaximized();
}

export async function closeNativeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}

export async function isNativeWindowMaximized(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow().isMaximized();
}

export async function setNativeWindowDecorations(enabled: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setDecorations(enabled);
}

export async function pickNativeSavePath(
  defaultFileName: string,
  extension: string,
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { save } = await import("@tauri-apps/plugin-dialog");
  const selected = await save({
    title: "保存歌曲文件",
    defaultPath: defaultFileName,
    filters: [
      {
        name: `${extension.toUpperCase()} 音频`,
        extensions: [extension],
      },
    ],
  });
  return typeof selected === "string" && selected.trim() ? selected : null;
}

export interface TauriSavedFileResult {
  path: string;
  size: number;
  lastModifiedMs: number;
}

export async function saveFileInNativeFolder(params: {
  dirPath: string;
  subDir?: string;
  fileName: string;
  bytes: Uint8Array;
}): Promise<TauriSavedFileResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<TauriSavedFileResult>("save_file_in_folder", {
    dirPath: params.dirPath,
    subDir: params.subDir ?? null,
    fileName: params.fileName,
    bytes: Array.from(params.bytes),
  });
}

export async function writeNativeFileBytes(filePath: string, bytes: Uint8Array): Promise<void> {
  const { writeFile } = await import("@tauri-apps/plugin-fs");
  await writeFile(filePath, bytes);
}

export async function subscribeNativeWindowResize(
  onResize: (maximized: boolean) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  const unlisten = await win.onResized(async () => {
    const maximized = await win.isMaximized();
    onResize(maximized);
  });
  return unlisten;
}

export async function getNativeAppVersion(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { getVersion } = await import("@tauri-apps/api/app");
  return getVersion();
}

export async function openExternalUrl(url: string): Promise<void> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error("仅支持打开 HTTP/HTTPS 链接");
  }

  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke<void>("open_external_url", { url: trimmed });
      return;
    } catch {
      // Fall back to window.open if native opener fails
    }
  }

  if (typeof window !== "undefined") {
    window.open(trimmed, "_blank", "noopener,noreferrer");
  }
}

export interface DesktopLyricsWindowOptions {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  locked?: boolean;
}

export interface NativeWindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function openDesktopLyricsWindow(options?: DesktopLyricsWindowOptions): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke<void>("open_desktop_lyrics_window", {
    x: options?.x ?? null,
    y: options?.y ?? null,
    width: options?.width ?? null,
    height: options?.height ?? null,
    locked: options?.locked ?? false,
  });
}

export async function closeDesktopLyricsWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke<void>("close_desktop_lyrics_window");
}

export async function setDesktopLyricsLocked(locked: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke<void>("set_desktop_lyrics_locked", { locked });
}

export async function isDesktopLyricsWindowOpen(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean>("is_desktop_lyrics_open");
}

export async function emitToTauriWindow(
  targetLabel: string,
  event: string,
  payload?: unknown,
): Promise<void> {
  if (!isTauriRuntime()) return;
  const { emitTo } = await import("@tauri-apps/api/event");
  await emitTo(targetLabel, event, payload);
}

export async function listenTauriEvent<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<T>(event, (ev) => handler(ev.payload));
}

export async function subscribeNativeWindowBounds(
  onBounds: (bounds: NativeWindowBounds) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();

  let timer: number | null = null;
  const scheduleEmit = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      timer = null;
      try {
        const [pos, size] = await Promise.all([win.outerPosition(), win.outerSize()]);
        onBounds({
          x: pos.x,
          y: pos.y,
          width: size.width,
          height: size.height,
        });
      } catch {
        // Ignore window bounds errors during teardown.
      }
    }, 300);
  };

  const [unlistenMove, unlistenResize] = await Promise.all([
    win.onMoved(scheduleEmit),
    win.onResized(scheduleEmit),
  ]);

  return () => {
    if (timer !== null) window.clearTimeout(timer);
    unlistenMove();
    unlistenResize();
  };
}
