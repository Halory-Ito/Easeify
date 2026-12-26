import { useCallback, useEffect, useState } from "react";
import { NETEASE_AUDIO_LEVELS, type NeteaseAudioLevel } from "@/lib/netease";

export interface AudioSourceSettings {
  quality: NeteaseAudioLevel;
  preferLocal: boolean;
}

export const AUDIO_QUALITY_OPTIONS: ReadonlyArray<{
  value: NeteaseAudioLevel;
  label: string;
}> = [
  { value: "standard", label: "标准" },
  { value: "exhigh", label: "极高" },
  { value: "lossless", label: "无损" },
  { value: "hires", label: "Hi-Res" },
];

const STORAGE_KEY = "easeify:audio-source-settings";
const CHANGE_EVENT = "easeify:audio-source-settings-change";

const DEFAULT_SETTINGS: AudioSourceSettings = {
  quality: "exhigh",
  preferLocal: true,
};

function isValidLevel(value: unknown): value is NeteaseAudioLevel {
  return typeof value === "string" && (NETEASE_AUDIO_LEVELS as readonly string[]).includes(value);
}

export function parseAudioSourceSettings(raw: string | null): AudioSourceSettings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<AudioSourceSettings>;
    return {
      quality: isValidLevel(parsed?.quality) ? parsed.quality : DEFAULT_SETTINGS.quality,
      preferLocal:
        typeof parsed?.preferLocal === "boolean"
          ? parsed.preferLocal
          : DEFAULT_SETTINGS.preferLocal,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function readAudioSourceSettings(): AudioSourceSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    return parseAudioSourceSettings(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveAudioSourceSettings(next: AudioSourceSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep selection for current session when storage is unavailable.
  }
}

export function useAudioSourceSettings() {
  const [settings, setSettings] = useState<AudioSourceSettings>(() => readAudioSourceSettings());

  useEffect(() => {
    const sync = () => setSettings(readAudioSourceSettings());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((patch: Partial<AudioSourceSettings>) => {
    const next: AudioSourceSettings = {
      ...readAudioSourceSettings(),
      ...patch,
    };
    saveAudioSourceSettings(next);
    setSettings(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return {
    settings,
    setQuality: useCallback((quality: NeteaseAudioLevel) => update({ quality }), [update]),
    setPreferLocal: useCallback((preferLocal: boolean) => update({ preferLocal }), [update]),
  };
}
