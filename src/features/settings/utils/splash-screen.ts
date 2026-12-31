export type SplashMediaKind = "image" | "video";

export interface SplashScreenSettings {
  enabled: boolean;
  mediaKind: SplashMediaKind | null;
  fileName: string;
  durationSec: number;
}

export const SPLASH_STORAGE_KEY = "easeify:splash";
export const SPLASH_ASSET_KEY = "easeify:splash";
export const SPLASH_CHANGE_EVENT = "easeify:splash-change";
export const SPLASH_PREVIEW_EVENT = "easeify:splash-preview";
export const SPLASH_PENDING_ATTR = "data-splash-pending";

/**
 * Inline boot script executed synchronously in `<head>` before `<body>` paints.
 * Applies the saved theme and marks `data-splash-pending="true"` when an enabled
 * splash screen is configured, preventing page content from flashing beforehand.
 */
export const SPLASH_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var isLyrics=location.pathname==="/desktop-lyrics";if(isLyrics){d.setAttribute("data-transparent","true");}var t=localStorage.getItem("easeify:theme");var r=t==="light"||(t==="system"&&window.matchMedia("(prefers-color-scheme: light)").matches)?"light":"dark";d.dataset.theme=r;d.classList.toggle("dark",r==="dark");if(isLyrics)return;var s=localStorage.getItem(${JSON.stringify(SPLASH_STORAGE_KEY)});if(s){var p=JSON.parse(s);if(p&&p.enabled&&(p.mediaKind==="image"||p.mediaKind==="video")){d.setAttribute(${JSON.stringify(SPLASH_PENDING_ATTR)},"true");}}}catch(e){}})();`;

export const SPLASH_MIN_DURATION_SEC = 1;
export const SPLASH_MAX_DURATION_SEC = 10;
export const SPLASH_DURATION_STEP_SEC = 0.5;
export const SPLASH_DEFAULT_DURATION_SEC = 2.5;
export const SPLASH_TRANSITION_MS = 500;

export const SPLASH_ACCEPT =
  "image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm,video/quicktime";

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "avif", "gif"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "mov"]);

export const DEFAULT_SPLASH_SETTINGS: SplashScreenSettings = {
  enabled: false,
  mediaKind: null,
  fileName: "",
  durationSec: SPLASH_DEFAULT_DURATION_SEC,
};

export function clampSplashDuration(value: number): number {
  if (!Number.isFinite(value)) return SPLASH_DEFAULT_DURATION_SEC;
  const clamped = Math.min(SPLASH_MAX_DURATION_SEC, Math.max(SPLASH_MIN_DURATION_SEC, value));
  return Math.round(clamped / SPLASH_DURATION_STEP_SEC) * SPLASH_DURATION_STEP_SEC;
}

export function detectSplashMediaKind(file: {
  type?: string;
  name?: string;
}): SplashMediaKind | null {
  const mime = file.type?.trim().toLowerCase() ?? "";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";

  const name = file.name?.trim().toLowerCase() ?? "";
  const dot = name.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = name.slice(dot + 1);
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  if (VIDEO_EXTENSIONS.has(ext)) return "video";
  return null;
}

export function parseSplashSettings(raw: string | null): SplashScreenSettings {
  if (!raw) return DEFAULT_SPLASH_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<SplashScreenSettings>;
    const mediaKind: SplashMediaKind | null =
      parsed.mediaKind === "image" || parsed.mediaKind === "video" ? parsed.mediaKind : null;
    const fileName = typeof parsed.fileName === "string" ? parsed.fileName.trim() : "";
    const durationSec = clampSplashDuration(
      typeof parsed.durationSec === "number" ? parsed.durationSec : SPLASH_DEFAULT_DURATION_SEC,
    );
    const enabled = Boolean(parsed.enabled && mediaKind);

    return {
      enabled,
      mediaKind,
      fileName,
      durationSec,
    };
  } catch {
    return DEFAULT_SPLASH_SETTINGS;
  }
}

export function shouldShowSplashOnBoot(raw: string | null): boolean {
  const parsed = parseSplashSettings(raw);
  return Boolean(parsed.enabled && parsed.mediaKind);
}

export function formatSplashDuration(durationSec: number): string {
  const normalized = clampSplashDuration(durationSec);
  return `${Number.isInteger(normalized) ? normalized.toFixed(0) : normalized.toFixed(1)} 秒`;
}
