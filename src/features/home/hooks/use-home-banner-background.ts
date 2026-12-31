import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { toast } from "sonner";
import { getEaseifyDb } from "@/lib/db/db";
import {
  clampImagePosition,
  DEFAULT_IMAGE_POSITION,
  type ImagePosition,
  parseImagePosition,
} from "@/lib/image-position";

const HOME_BANNER_ASSET_KEY = "easeify:home-banner-bg";
const HOME_BANNER_POSITION_KEY = "easeify:home-banner-position";
const HOME_BANNER_CUSTOM_FLAG_KEY = "easeify:home-banner-has-custom";

export type BannerPosition = ImagePosition;
export const DEFAULT_BANNER_POSITION = DEFAULT_IMAGE_POSITION;

let memoryCustomBanner: { updatedAt: number; objectUrl: string } | null = null;

function readCustomBannerHint(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HOME_BANNER_CUSTOM_FLAG_KEY);
    if (raw === "1") return true;
    if (raw === "0") return false;
  } catch {
    // Ignore storage access errors.
  }
  return null;
}

function writeCustomBannerHint(hasCustom: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HOME_BANNER_CUSTOM_FLAG_KEY, hasCustom ? "1" : "0");
  } catch {
    // Ignore storage access errors.
  }
}

function setMemoryCustomBanner(blob: Blob, updatedAt: number): string {
  if (memoryCustomBanner && memoryCustomBanner.updatedAt === updatedAt) {
    return memoryCustomBanner.objectUrl;
  }
  const prevUrl = memoryCustomBanner?.objectUrl;
  const nextUrl = URL.createObjectURL(blob);
  memoryCustomBanner = { updatedAt, objectUrl: nextUrl };
  if (prevUrl && typeof window !== "undefined") {
    window.setTimeout(() => URL.revokeObjectURL(prevUrl), 1000);
  }
  return nextUrl;
}

function clearMemoryCustomBanner(): void {
  const prevUrl = memoryCustomBanner?.objectUrl;
  memoryCustomBanner = null;
  if (prevUrl && typeof window !== "undefined") {
    window.setTimeout(() => URL.revokeObjectURL(prevUrl), 1000);
  }
}

function persistBannerPosition(pos: BannerPosition): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HOME_BANNER_POSITION_KEY, JSON.stringify(pos));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function useHomeBannerBackground() {
  const [busy, setBusy] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(
    () => memoryCustomBanner?.objectUrl ?? null,
  );
  const [customHint, setCustomHint] = useState<boolean | null>(() =>
    memoryCustomBanner ? true : null,
  );
  const [position, setPosition] = useState<BannerPosition>(DEFAULT_BANNER_POSITION);

  useIsomorphicLayoutEffect(() => {
    if (typeof window === "undefined") return;
    setCustomHint((prev) => (prev !== null ? prev : readCustomBannerHint()));
    try {
      setPosition(parseImagePosition(window.localStorage.getItem(HOME_BANNER_POSITION_KEY)));
    } catch {
      setPosition(DEFAULT_BANNER_POSITION);
    }
  }, []);

  const asset = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return null;
    return (await db.appAssets.get(HOME_BANNER_ASSET_KEY)) ?? null;
  }, []);

  useEffect(() => {
    if (asset === undefined) return;
    if (!asset?.blob) {
      clearMemoryCustomBanner();
      setObjectUrl(null);
      setCustomHint(false);
      writeCustomBannerHint(false);
      return;
    }
    const url = setMemoryCustomBanner(asset.blob, asset.updatedAt);
    setObjectUrl(url);
    setCustomHint(true);
    writeCustomBannerHint(true);
  }, [asset]);

  const savePosition = useCallback((next: BannerPosition) => {
    const clamped = clampImagePosition(next);
    setPosition(clamped);
    persistBannerPosition(clamped);
  }, []);

  const changeBanner = useCallback(async (file: File) => {
    const db = getEaseifyDb();
    if (!db) {
      toast.error("本地数据库不可用");
      return;
    }

    setBusy(true);
    let probeUrl = "";
    try {
      probeUrl = URL.createObjectURL(file);
      const image = new Image();
      image.src = probeUrl;
      await image.decode();

      const updatedAt = Date.now();
      await db.appAssets.put({
        key: HOME_BANNER_ASSET_KEY,
        name: file.name,
        blob: file,
        mimeType: file.type || "image/jpeg",
        updatedAt,
      });
      setObjectUrl(setMemoryCustomBanner(file, updatedAt));
      setCustomHint(true);
      writeCustomBannerHint(true);
      setPosition(DEFAULT_BANNER_POSITION);
      persistBannerPosition(DEFAULT_BANNER_POSITION);
      toast.success("已更新首页背景图");
    } catch {
      toast.error("无法保存背景图，请检查图片格式或本地存储空间");
    } finally {
      if (probeUrl) URL.revokeObjectURL(probeUrl);
      setBusy(false);
    }
  }, []);

  const resetBanner = useCallback(async () => {
    const db = getEaseifyDb();
    if (!db) return;

    setBusy(true);
    try {
      await db.appAssets.delete(HOME_BANNER_ASSET_KEY);
      clearMemoryCustomBanner();
      setObjectUrl(null);
      setCustomHint(false);
      writeCustomBannerHint(false);
      setPosition(DEFAULT_BANNER_POSITION);
      persistBannerPosition(DEFAULT_BANNER_POSITION);
      toast.success("已恢复默认背景图");
    } catch {
      toast.error("恢复默认背景图失败");
    } finally {
      setBusy(false);
    }
  }, []);

  const hasCustomBanner = asset !== undefined ? Boolean(asset?.blob) : customHint === true;
  const bannerLoading =
    (asset === undefined && customHint === null) || (hasCustomBanner && !objectUrl);

  return {
    customBannerUrl: objectUrl,
    hasCustomBanner,
    bannerLoading,
    position,
    busy,
    changeBanner,
    resetBanner,
    savePosition,
  };
}
