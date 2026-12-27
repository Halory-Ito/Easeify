import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { getEaseifyDb } from "@/lib/db/db";

const LIKED_COVER_ASSET_KEY = "easeify:liked-cover";

export function useLikedCover() {
  const [busy, setBusy] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  const asset = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return null;
    return (await db.appAssets.get(LIKED_COVER_ASSET_KEY)) ?? null;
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

  const saveCover = useCallback(async (blob: Blob, name = "liked-cover.jpg") => {
    const db = getEaseifyDb();
    if (!db) {
      toast.error("本地数据库不可用");
      return false;
    }

    setBusy(true);
    try {
      await db.appAssets.put({
        key: LIKED_COVER_ASSET_KEY,
        name,
        blob,
        mimeType: blob.type || "image/jpeg",
        updatedAt: Date.now(),
      });
      toast.success("已更新「我喜欢」封面");
      return true;
    } catch {
      toast.error("保存封面失败，请检查本地存储空间");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const resetCover = useCallback(async () => {
    const db = getEaseifyDb();
    if (!db) return false;

    setBusy(true);
    try {
      await db.appAssets.delete(LIKED_COVER_ASSET_KEY);
      toast.success("已恢复默认封面");
      return true;
    } catch {
      toast.error("恢复默认封面失败");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    customCoverUrl: objectUrl,
    hasCustomCover: Boolean(asset?.blob),
    busy,
    saveCover,
    resetCover,
  };
}
