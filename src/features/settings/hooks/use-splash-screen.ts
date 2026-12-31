import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  clampSplashDuration,
  DEFAULT_SPLASH_SETTINGS,
  detectSplashMediaKind,
  parseSplashSettings,
  SPLASH_ASSET_KEY,
  SPLASH_CHANGE_EVENT,
  SPLASH_PENDING_ATTR,
  SPLASH_PREVIEW_EVENT,
  SPLASH_STORAGE_KEY,
  SPLASH_TRANSITION_MS,
  type SplashMediaKind,
  type SplashScreenSettings,
} from "@/features/settings/utils/splash-screen";
import { getEaseifyDb } from "@/lib/db/db";

export type SplashOverlayPhase = "hidden" | "loading" | "entering" | "visible" | "exiting";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

let initialSplashFinished = false;

function clearSplashPendingFlag(): void {
  if (typeof document === "undefined") return;
  document.documentElement.removeAttribute(SPLASH_PENDING_ATTR);
}

export function readSplashSettings(): SplashScreenSettings {
  if (typeof window === "undefined") return DEFAULT_SPLASH_SETTINGS;
  try {
    return parseSplashSettings(window.localStorage.getItem(SPLASH_STORAGE_KEY));
  } catch {
    return DEFAULT_SPLASH_SETTINGS;
  }
}

function saveSplashSettings(settings: SplashScreenSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SPLASH_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore restricted storage errors.
  }
}

async function verifyMediaFile(url: string, kind: SplashMediaKind): Promise<void> {
  if (kind === "image") {
    const image = new Image();
    image.src = url;
    await image.decode();
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("视频解析超时"));
    }, 8000);

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };

    video.onloadedmetadata = () => {
      const valid = video.videoWidth > 0 && video.videoHeight > 0;
      cleanup();
      if (valid) resolve();
      else reject(new Error("无法识别视频画面"));
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("视频格式不受支持"));
    };

    video.src = url;
  });
}

export function useSplashScreenSettings() {
  const [settings, setSettings] = useState<SplashScreenSettings>(() => readSplashSettings());
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let currentUrl = "";

    async function loadAsset() {
      const latest = readSplashSettings();
      if (active) setSettings(latest);

      const db = getEaseifyDb();
      if (!db) return;
      try {
        const asset = await db.appAssets.get(SPLASH_ASSET_KEY);
        if (!active) return;
        if (asset?.blob) {
          currentUrl = URL.createObjectURL(asset.blob);
          setPreviewUrl(currentUrl);
        } else {
          setPreviewUrl("");
        }
      } catch {
        if (active) setError("无法读取本地启动画面素材");
      }
    }

    const sync = () => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
        currentUrl = "";
      }
      void loadAsset();
    };

    void loadAsset();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === SPLASH_STORAGE_KEY) sync();
    };

    window.addEventListener(SPLASH_CHANGE_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      window.removeEventListener(SPLASH_CHANGE_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, []);

  const commitSettings = useCallback((next: SplashScreenSettings) => {
    saveSplashSettings(next);
    setSettings(next);
    window.dispatchEvent(new Event(SPLASH_CHANGE_EVENT));
  }, []);

  const changeMedia = useCallback(
    async (file: File | null) => {
      setBusy(true);
      setError("");
      let probeUrl = "";

      try {
        const db = getEaseifyDb();
        if (!db) throw new Error("本地存储不可用");

        if (!file) {
          await db.appAssets.delete(SPLASH_ASSET_KEY);
          commitSettings({
            ...settings,
            enabled: false,
            mediaKind: null,
            fileName: "",
          });
          return;
        }

        const kind = detectSplashMediaKind(file);
        if (!kind) {
          throw new Error("仅支持常见图片（JPG/PNG/WebP/GIF）或视频（MP4/WebM/MOV）格式");
        }

        probeUrl = URL.createObjectURL(file);
        await verifyMediaFile(probeUrl, kind);

        await db.appAssets.put({
          key: SPLASH_ASSET_KEY,
          name: file.name,
          blob: file,
          mimeType: file.type || (kind === "video" ? "video/mp4" : "image/png"),
          updatedAt: Date.now(),
        });

        commitSettings({
          ...settings,
          enabled: true,
          mediaKind: kind,
          fileName: file.name,
        });
      } catch (err) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : file
              ? "无法保存启动画面，请检查文件格式和本地存储空间"
              : "无法移除启动画面",
        );
      } finally {
        if (probeUrl) URL.revokeObjectURL(probeUrl);
        setBusy(false);
      }
    },
    [commitSettings, settings],
  );

  const setEnabled = useCallback(
    (enabled: boolean) => {
      if (!settings.mediaKind) return;
      setError("");
      commitSettings({ ...settings, enabled });
    },
    [commitSettings, settings],
  );

  const setDurationSec = useCallback(
    (durationSec: number) => {
      setError("");
      commitSettings({ ...settings, durationSec: clampSplashDuration(durationSec) });
    },
    [commitSettings, settings],
  );

  const triggerPreview = useCallback(() => {
    if (!settings.mediaKind) return;
    window.dispatchEvent(new Event(SPLASH_PREVIEW_EVENT));
  }, [settings.mediaKind]);

  return {
    settings,
    previewUrl,
    busy,
    error,
    changeMedia,
    setEnabled,
    setDurationSec,
    triggerPreview,
  };
}

export function useSplashOverlay() {
  const [phase, setPhase] = useState<SplashOverlayPhase>("hidden");
  const [isPreview, setIsPreview] = useState(false);
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaKind, setMediaKind] = useState<SplashMediaKind | null>(null);

  const phaseRef = useRef<SplashOverlayPhase>(phase);
  phaseRef.current = phase;
  const mediaUrlRef = useRef("");
  const holdTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const clearTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const revokeCurrentUrl = useCallback(() => {
    if (mediaUrlRef.current) {
      URL.revokeObjectURL(mediaUrlRef.current);
      mediaUrlRef.current = "";
    }
    setMediaUrl("");
  }, []);

  const dismiss = useCallback(() => {
    if (phaseRef.current === "hidden" || phaseRef.current === "exiting") return;
    runIdRef.current += 1;
    initialSplashFinished = true;
    clearSplashPendingFlag();
    clearTimers();
    setPhase("exiting");
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setPhase("hidden");
      revokeCurrentUrl();
    }, SPLASH_TRANSITION_MS);
  }, [clearTimers, revokeCurrentUrl]);

  const scheduleVisiblePhase = useCallback(
    (nextDurationSec: number) => {
      clearTimers();
      setPhase("entering");
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          setPhase("visible");
          holdTimerRef.current = window.setTimeout(() => {
            holdTimerRef.current = null;
            dismiss();
          }, nextDurationSec * 1000);
        });
      });
    },
    [clearTimers, dismiss],
  );

  const startPlayback = useCallback(
    async (preview: boolean) => {
      const runId = ++runIdRef.current;
      clearTimers();
      revokeCurrentUrl();
      setIsPreview(preview);

      const current = readSplashSettings();
      const shouldRun = preview
        ? Boolean(current.mediaKind)
        : Boolean(current.enabled && current.mediaKind);

      if (!shouldRun || !current.mediaKind) {
        if (!preview) initialSplashFinished = true;
        clearSplashPendingFlag();
        setPhase("hidden");
        return;
      }

      if (!preview) {
        setPhase("loading");
      }

      const db = getEaseifyDb();
      if (!db) {
        if (!preview) initialSplashFinished = true;
        clearSplashPendingFlag();
        setPhase("hidden");
        return;
      }

      try {
        const asset = await db.appAssets.get(SPLASH_ASSET_KEY);
        if (runId !== runIdRef.current) return;
        if (!asset?.blob) {
          if (!preview) initialSplashFinished = true;
          clearSplashPendingFlag();
          setPhase("hidden");
          return;
        }
        const nextUrl = URL.createObjectURL(asset.blob);
        if (current.mediaKind === "image" && typeof Image !== "undefined") {
          const probe = new Image();
          probe.src = nextUrl;
          await probe.decode().catch(() => {});
          if (runId !== runIdRef.current) {
            URL.revokeObjectURL(nextUrl);
            return;
          }
        }
        mediaUrlRef.current = nextUrl;
        setMediaKind(current.mediaKind);
        setMediaUrl(nextUrl);
        scheduleVisiblePhase(current.durationSec);
      } catch {
        if (runId === runIdRef.current) {
          if (!preview) initialSplashFinished = true;
          clearSplashPendingFlag();
          setPhase("hidden");
        }
      }
    },
    [clearTimers, revokeCurrentUrl, scheduleVisiblePhase],
  );

  useIsomorphicLayoutEffect(() => {
    if (!initialSplashFinished) {
      const initial = readSplashSettings();
      if (initial.enabled && initial.mediaKind) {
        setIsPreview(false);
        setPhase("loading");
        void startPlayback(false);
      } else {
        initialSplashFinished = true;
        clearSplashPendingFlag();
      }
    } else {
      clearSplashPendingFlag();
    }

    const handlePreview = () => {
      void startPlayback(true);
    };

    window.addEventListener(SPLASH_PREVIEW_EVENT, handlePreview);
    return () => {
      window.removeEventListener(SPLASH_PREVIEW_EVENT, handlePreview);
      runIdRef.current += 1;
      clearTimers();
      revokeCurrentUrl();
    };
  }, [startPlayback, clearTimers, revokeCurrentUrl]);

  // Once the z-[100] overlay is mounted on screen, lift the z-[99] pre-paint curtain.
  useEffect(() => {
    if (phase !== "hidden") {
      clearSplashPendingFlag();
    }
  }, [phase]);

  useEffect(() => {
    if (phase === "hidden") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, dismiss]);

  return {
    phase,
    isPreview,
    mediaUrl,
    mediaKind,
    dismiss,
  };
}
