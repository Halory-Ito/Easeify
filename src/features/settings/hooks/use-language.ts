import { useCallback, useEffect, useState } from "react";

export type UiLanguage = "zh-CN";

export interface UiLanguageOption {
  value: UiLanguage;
  label: string;
}

export const UI_LANGUAGE_OPTIONS: UiLanguageOption[] = [{ value: "zh-CN", label: "简体中文" }];

const LANGUAGE_STORAGE_KEY = "easeify:language";
const LANGUAGE_EVENT = "easeify:language-change";
const DEFAULT_LANGUAGE: UiLanguage = "zh-CN";

const VALID_LANGUAGES = new Set<string>(UI_LANGUAGE_OPTIONS.map((item) => item.value));

function readStoredLanguage(): UiLanguage {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE;
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw && VALID_LANGUAGES.has(raw)) {
      return raw as UiLanguage;
    }
  } catch {
    // Ignore restricted storage errors
  }
  return DEFAULT_LANGUAGE;
}

function saveLanguage(language: UiLanguage): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore restricted storage errors
  }
}

function applyLanguageToDocument(language: UiLanguage): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = language;
}

export function useLanguageSync(): void {
  useEffect(() => {
    const sync = () => {
      applyLanguageToDocument(readStoredLanguage());
    };
    sync();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LANGUAGE_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(LANGUAGE_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);
}

export function useLanguage(): {
  language: UiLanguage;
  setLanguage: (next: UiLanguage) => void;
} {
  const [language, setLanguageState] = useState<UiLanguage>(() => readStoredLanguage());

  useEffect(() => {
    const sync = () => {
      const stored = readStoredLanguage();
      setLanguageState(stored);
      applyLanguageToDocument(stored);
    };
    sync();
    window.addEventListener(LANGUAGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setLanguage = useCallback((next: UiLanguage) => {
    saveLanguage(next);
    setLanguageState(next);
    applyLanguageToDocument(next);
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
  }, []);

  return { language, setLanguage };
}
