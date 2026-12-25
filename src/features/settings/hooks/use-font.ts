import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { getEaseifyDb } from "@/lib/db/db";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { isTauriRuntime, listNativeSystemFonts } from "@/lib/tauri";
import { listSystemFontsFn } from "@/server/fonts";

export type FontMode = "default" | "installed" | "file";

export interface FontPreference {
  mode: FontMode;
  /** Selected local installed font family name when `mode === "installed"` */
  fontFamily: string;
  /** Uploaded font file name when `mode === "file"` */
  customFileName?: string;
}

const FONT_STORAGE_KEY = "easeify:font";
const FONT_EVENT = "easeify:font-change";
const CUSTOM_FONT_ASSET_KEY = "custom-font";
const CUSTOM_FONT_FAMILY = "EaseifyCustomFont";

const FALLBACK_STACK =
  'system-ui, -apple-system, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif';

const DEFAULT_PREFERENCE: FontPreference = {
  mode: "default",
  fontFamily: "",
};

interface WindowWithLocalFonts extends Window {
  queryLocalFonts?: () => Promise<Array<{ family: string }>>;
}

let activeFontFace: FontFace | null = null;

function readStoredFontPreference(): FontPreference {
  if (typeof window === "undefined") return DEFAULT_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(FONT_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCE;
    const parsed = JSON.parse(raw) as Partial<FontPreference> & { customFontName?: string };
    const mode: FontMode =
      parsed.mode === "installed" || parsed.mode === "file" ? parsed.mode : "default";
    const fontFamily =
      typeof parsed.fontFamily === "string"
        ? parsed.fontFamily
        : typeof parsed.customFontName === "string"
          ? parsed.customFontName
          : "";
    return {
      mode,
      fontFamily,
      customFileName: typeof parsed.customFileName === "string" ? parsed.customFileName : undefined,
    };
  } catch {
    return DEFAULT_PREFERENCE;
  }
}

function saveFontPreference(pref: FontPreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FONT_STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore restricted storage errors
  }
}

export function quoteFontFamily(name: string): string {
  const cleaned = name.replace(/["'\\;]/g, "").trim();
  if (!cleaned) return "";
  return `"${cleaned}"`;
}

async function registerCustomFontBlob(blob: Blob): Promise<void> {
  if (typeof window === "undefined" || typeof FontFace === "undefined") return;
  const buffer = await blob.arrayBuffer();
  const face = new FontFace(CUSTOM_FONT_FAMILY, buffer);
  const loaded = await face.load();

  if (activeFontFace) {
    document.fonts.delete(activeFontFace);
  }
  document.fonts.add(loaded);
  activeFontFace = loaded;
}

async function applyFontToDocument(pref: FontPreference): Promise<void> {
  if (typeof document === "undefined") return;
  const rootStyle = document.documentElement.style;

  if (pref.mode === "default") {
    rootStyle.removeProperty("--font-sans");
    rootStyle.removeProperty("--font-title");
    return;
  }

  if (pref.mode === "file") {
    const db = getEaseifyDb();
    const record = db ? await db.appAssets.get(CUSTOM_FONT_ASSET_KEY) : undefined;
    if (record?.blob) {
      await registerCustomFontBlob(record.blob);
      const stack = `"${CUSTOM_FONT_FAMILY}", ${FALLBACK_STACK}`;
      rootStyle.setProperty("--font-sans", stack);
      rootStyle.setProperty("--font-title", stack);
      return;
    }
    rootStyle.removeProperty("--font-sans");
    rootStyle.removeProperty("--font-title");
    return;
  }

  const quoted = quoteFontFamily(pref.fontFamily);
  if (!quoted) {
    rootStyle.removeProperty("--font-sans");
    rootStyle.removeProperty("--font-title");
    return;
  }
  const stack = `${quoted}, ${FALLBACK_STACK}`;
  rootStyle.setProperty("--font-sans", stack);
  rootStyle.setProperty("--font-title", stack);
}

async function fetchInstalledSystemFonts(): Promise<string[]> {
  if (typeof window === "undefined") return [];

  if (isTauriRuntime()) {
    try {
      const nativeFonts = await listNativeSystemFonts();
      if (nativeFonts.length > 0) return nativeFonts;
    } catch {
      // Fall through to browser Local Font Access API
    }
  }

  // Try Chromium Local Font Access API when already granted
  const win = window as WindowWithLocalFonts;
  if (typeof win.queryLocalFonts === "function") {
    try {
      const status = await navigator.permissions.query({
        name: "local-fonts" as PermissionName,
      });
      if (status.state === "granted") {
        const faces = await win.queryLocalFonts();
        const families = Array.from(
          new Set(faces.map((f) => f.family.trim()).filter((f) => f && !f.startsWith("@"))),
        ).sort((a, b) => a.localeCompare(b, "zh-CN"));
        if (families.length > 0) return families;
      }
    } catch {
      // Fall through to server-side OS font query
    }
  }

  // Web mode fallback: query host OS installed fonts via TanStack Start Server Fn
  try {
    return await listSystemFontsFn();
  } catch {
    return [];
  }
}

export function useSystemFonts() {
  return useQuery({
    queryKey: ["system-fonts"],
    queryFn: fetchInstalledSystemFonts,
    ...getFreshnessPolicy("STATIC"),
    enabled: typeof window !== "undefined",
  });
}

export function getFontDisplayLabel(pref: FontPreference): string {
  if (pref.mode === "installed" && pref.fontFamily.trim()) {
    return pref.fontFamily.trim();
  }
  if (pref.mode === "file" && pref.customFileName) {
    return pref.customFileName;
  }
  return "默认（Spotify 风格）";
}

export function useFontSync(): void {
  useEffect(() => {
    const sync = () => {
      void applyFontToDocument(readStoredFontPreference());
    };
    sync();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === FONT_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(FONT_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(FONT_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

export function useFont() {
  const [preference, setPreference] = useState<FontPreference>(() => readStoredFontPreference());
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setPreference(readStoredFontPreference());
    };
    sync();
    window.addEventListener(FONT_EVENT, sync);
    return () => window.removeEventListener(FONT_EVENT, sync);
  }, []);

  const updatePreference = useCallback((next: FontPreference) => {
    setError(null);
    saveFontPreference(next);
    setPreference(next);
    void applyFontToDocument(next);
    window.dispatchEvent(new Event(FONT_EVENT));
  }, []);

  const selectInstalledFont = useCallback(
    (fontFamily: string) => {
      updatePreference({
        ...preference,
        mode: fontFamily.trim() ? "installed" : "default",
        fontFamily: fontFamily.trim(),
      });
    },
    [preference, updatePreference],
  );

  const uploadFontFile = useCallback(async (file: File) => {
    const db = getEaseifyDb();
    if (!db) return;

    setLoadingFile(true);
    setError(null);
    try {
      await registerCustomFontBlob(file);

      await db.appAssets.put({
        key: CUSTOM_FONT_ASSET_KEY,
        name: file.name,
        blob: file,
        mimeType: file.type || "font/ttf",
        updatedAt: Date.now(),
      });

      const next: FontPreference = {
        mode: "file",
        fontFamily: "",
        customFileName: file.name,
      };
      saveFontPreference(next);
      setPreference(next);
      await applyFontToDocument(next);
      window.dispatchEvent(new Event(FONT_EVENT));
    } catch {
      setError("无法解析该字体文件，请选择有效的 .ttf / .otf / .woff / .woff2 字体");
    } finally {
      setLoadingFile(false);
    }
  }, []);

  const resetFont = useCallback(async () => {
    setError(null);
    const db = getEaseifyDb();
    if (db) {
      await db.appAssets.delete(CUSTOM_FONT_ASSET_KEY);
    }
    if (activeFontFace && typeof document !== "undefined") {
      document.fonts.delete(activeFontFace);
      activeFontFace = null;
    }
    updatePreference(DEFAULT_PREFERENCE);
  }, [updatePreference]);

  return {
    preference,
    loadingFile,
    error,
    selectInstalledFont,
    uploadFontFile,
    resetFont,
  };
}
