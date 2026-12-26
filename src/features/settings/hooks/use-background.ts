import { createContext, useContext, useEffect, useState } from "react";

const key = "easeify:background";
const defaults = { blur: 12, mask: 65 };

export function useBackgroundState() {
  const [url, setUrl] = useState("");
  const [effects, setEffects] = useState(defaults);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = JSON.parse(localStorage.getItem(key) ?? "null");
        if (
          Number.isInteger(saved?.blur) &&
          saved.blur >= 0 &&
          saved.blur <= 40 &&
          Number.isInteger(saved.mask) &&
          saved.mask >= 0 &&
          saved.mask <= 100
        ) {
          setEffects({ blur: saved.blur, mask: saved.mask });
        }
      } catch {
        // Keep the defaults when preferences are unavailable.
      }
      try {
        const { getEaseifyDb } = await import("@/lib/db/db");
        const asset = await getEaseifyDb()?.appAssets.get(key);
        if (active && asset) setUrl(URL.createObjectURL(asset.blob));
      } catch {
        if (active) setError("无法读取本地背景图片");
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function changeImage(file: File | null) {
    setBusy(true);
    setError("");
    let next = "";
    try {
      const { getEaseifyDb } = await import("@/lib/db/db");
      const db = getEaseifyDb();
      if (!db) throw new Error();
      if (file) {
        next = URL.createObjectURL(file);
        const image = new Image();
        image.src = next;
        await image.decode();
        await db.appAssets.put({
          key,
          name: file.name,
          blob: file,
          mimeType: file.type,
          updatedAt: Date.now(),
        });
      } else {
        await db.appAssets.delete(key);
      }
      setUrl(next);
    } catch {
      if (next) URL.revokeObjectURL(next);
      setError(file ? "无法保存背景，请检查图片格式和本地存储空间" : "无法移除背景图片");
    } finally {
      setBusy(false);
    }
  }

  function adjust(field: keyof typeof defaults, value: number) {
    const next = { ...effects, [field]: value };
    setEffects(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setError("背景效果仅在本次使用期间生效");
    }
  }

  return { url, effects, busy, error, changeImage, adjust };
}

export const BackgroundContext = createContext<ReturnType<typeof useBackgroundState> | null>(null);

export function useBackground() {
  const state = useContext(BackgroundContext);
  if (!state) throw new Error("Missing BackgroundContext");
  return state;
}
