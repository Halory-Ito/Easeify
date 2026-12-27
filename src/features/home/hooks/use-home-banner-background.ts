import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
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

export type BannerPosition = ImagePosition;
export const DEFAULT_BANNER_POSITION = DEFAULT_IMAGE_POSITION;

function persistBannerPosition(pos: BannerPosition): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HOME_BANNER_POSITION_KEY, JSON.stringify(pos));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function useHomeBannerBackground() {
  const [busy, setBusy] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [position, setPosition] = useState<BannerPosition>(DEFAULT_BANNER_POSITION);

  useEffect(() => {
    if (typeof window === "undefined") return;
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
    if (!asset?.blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(asset.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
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

      await db.appAssets.put({
        key: HOME_BANNER_ASSET_KEY,
        name: file.name,
        blob: file,
        mimeType: file.type || "image/jpeg",
        updatedAt: Date.now(),
      });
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
      setPosition(DEFAULT_BANNER_POSITION);
      persistBannerPosition(DEFAULT_BANNER_POSITION);
      toast.success("已恢复默认背景图");
    } catch {
      toast.error("恢复默认背景图失败");
    } finally {
      setBusy(false);
    }
  }, []);

  const hasCustomBanner = Boolean(asset?.blob);
  const bannerLoading = asset === undefined || (hasCustomBanner && !objectUrl);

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
