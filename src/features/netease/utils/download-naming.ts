import { ONLINE_QUALITY_META } from "@/features/netease/utils/audio-levels";
import type { Track } from "@/lib/db/db";
import { NETEASE_AUDIO_LEVELS, type NeteaseAudioLevel } from "@/lib/netease";

export const NAMING_PRESETS = [
  { id: "artist-title", label: "歌手 - 歌名", template: "{artist} - {title}" },
  { id: "title-artist", label: "歌名 - 歌手", template: "{title} - {artist}" },
  { id: "title", label: "仅歌名", template: "{title}" },
  {
    id: "artist-album-title",
    label: "歌手 - 专辑 - 歌名",
    template: "{artist} - {album} - {title}",
  },
  { id: "custom", label: "自定义", template: "{artist} - {title}" },
] as const;

export type NamingPresetId = (typeof NAMING_PRESETS)[number]["id"];

export const FOLDER_MODES = [
  { id: "none", label: "直接保存" },
  { id: "artist", label: "按歌手" },
  { id: "album", label: "按专辑" },
  { id: "artist-album", label: "按歌手和专辑" },
  { id: "playlist", label: "按文件夹和歌单" },
] as const;

export type FolderMode = (typeof FOLDER_MODES)[number]["id"];
export interface DownloadPreferences {
  quality: NeteaseAudioLevel;
  namingPreset: NamingPresetId;
  customTemplate: string;
  folderId: string;
  folderMode: FolderMode;
  embedLyrics: boolean;
  includeLyrics: boolean;
}

const STORAGE_KEY = "easeify:download-preferences";

const DEFAULT_PREFERENCES: DownloadPreferences = {
  quality: "lossless",
  namingPreset: "artist-title",
  customTemplate: "{artist} - {title}",
  folderId: "",
  folderMode: "none",
  embedLyrics: true,
  includeLyrics: false,
};

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function isNamingPreset(value: unknown): value is NamingPresetId {
  return typeof value === "string" && NAMING_PRESETS.some((item) => item.id === value);
}

function isFolderMode(value: unknown): value is FolderMode {
  return typeof value === "string" && FOLDER_MODES.some((item) => item.id === value);
}

function isAudioLevel(value: unknown): value is NeteaseAudioLevel {
  return typeof value === "string" && (NETEASE_AUDIO_LEVELS as readonly string[]).includes(value);
}

export function parseDownloadPreferences(raw: string | null): DownloadPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<DownloadPreferences> & {
      createAlbumFolder?: boolean;
    };
    return {
      quality: isAudioLevel(parsed?.quality) ? parsed.quality : DEFAULT_PREFERENCES.quality,
      namingPreset: isNamingPreset(parsed?.namingPreset)
        ? parsed.namingPreset
        : DEFAULT_PREFERENCES.namingPreset,
      customTemplate:
        typeof parsed?.customTemplate === "string" && parsed.customTemplate.trim()
          ? parsed.customTemplate
          : DEFAULT_PREFERENCES.customTemplate,
      folderId:
        typeof parsed?.folderId === "string" ? parsed.folderId : DEFAULT_PREFERENCES.folderId,
      folderMode: isFolderMode(parsed?.folderMode)
        ? parsed.folderMode
        : parsed?.createAlbumFolder === true
          ? "album"
          : "none",
      embedLyrics:
        typeof parsed?.embedLyrics === "boolean"
          ? parsed.embedLyrics
          : DEFAULT_PREFERENCES.embedLyrics,
      includeLyrics:
        typeof parsed?.includeLyrics === "boolean"
          ? parsed.includeLyrics
          : DEFAULT_PREFERENCES.includeLyrics,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function readDownloadPreferences(): DownloadPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    return parseDownloadPreferences(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveDownloadPreferences(prefs: DownloadPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or restriction errors.
  }
}

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += input[i];
    }
  }
  return out;
}

/**
 * Strips characters that are illegal in filenames on Windows/macOS/Linux.
 */
export function sanitizeFileName(raw: string): string {
  const cleaned = stripControlChars(raw)
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .trim();

  if (!cleaned) return "track";
  return RESERVED_WINDOWS_NAMES.test(cleaned) ? `${cleaned}_` : cleaned.slice(0, 180);
}

export function resolveTemplate(preset: NamingPresetId, customTemplate: string): string {
  if (preset === "custom") {
    return customTemplate.trim() || DEFAULT_PREFERENCES.customTemplate;
  }
  return (
    NAMING_PRESETS.find((item) => item.id === preset)?.template ??
    DEFAULT_PREFERENCES.customTemplate
  );
}

export function expectedExtensionForLevel(level: NeteaseAudioLevel): string {
  return ["standard", "higher", "exhigh"].includes(level) ? "mp3" : "flac";
}

export function resolveAudioExtension(
  formatHeader?: string | null,
  contentType?: string | null,
  fallbackLevel: NeteaseAudioLevel = "exhigh",
): string {
  const fmt = formatHeader?.trim().toLowerCase();
  if (fmt && /^[a-z0-9]{2,5}$/.test(fmt)) {
    return fmt === "mpeg" ? "mp3" : fmt;
  }
  const ct = contentType?.toLowerCase() ?? "";
  if (ct.includes("flac")) return "flac";
  if (ct.includes("mp4") || ct.includes("m4a")) return "m4a";
  if (ct.includes("aac")) return "aac";
  if (ct.includes("ogg")) return "ogg";
  if (ct.includes("wav")) return "wav";
  if (ct.includes("mpeg") || ct.includes("mp3")) return "mp3";
  return expectedExtensionForLevel(fallbackLevel);
}

export function buildDownloadBaseName(
  track: Pick<Track, "title" | "artists" | "album">,
  options: {
    preset: NamingPresetId;
    customTemplate: string;
    level: NeteaseAudioLevel;
  },
): string {
  const template = resolveTemplate(options.preset, options.customTemplate);
  const title = track.title.trim() || "未知歌曲";
  const artist =
    track.artists
      .map((a) => a.trim())
      .filter(Boolean)
      .join(", ") || "未知艺术家";
  const album = track.album.trim() || "未知专辑";
  const quality = ONLINE_QUALITY_META[options.level].badge;

  const rendered = template
    .replaceAll("{title}", title)
    .replaceAll("{artist}", artist)
    .replaceAll("{album}", album)
    .replaceAll("{quality}", quality);

  return sanitizeFileName(rendered);
}

export function resolveArtistFolderName(artists?: readonly string[]): string {
  const joined =
    artists
      ?.map((artist) => artist.trim())
      .filter(Boolean)
      .join(", ") || "";
  return sanitizeFileName(joined || "未知艺术家");
}

export function resolveAlbumFolderName(album?: string): string {
  return sanitizeFileName(album?.trim() || "未知专辑");
}

export function downloadSubdirectory(
  mode: FolderMode,
  options: {
    artists?: readonly string[];
    album?: string;
    playlistPath?: readonly string[];
  } = {},
): string | undefined {
  if (mode === "artist") return resolveArtistFolderName(options.artists);
  if (mode === "album") return resolveAlbumFolderName(options.album);
  if (mode === "artist-album") {
    return `${resolveArtistFolderName(options.artists)}/${resolveAlbumFolderName(options.album)}`;
  }
  if (mode === "playlist" && options.playlistPath?.length) {
    return options.playlistPath.map(sanitizeFileName).join("/");
  }
  return undefined;
}

export function buildDownloadPreviewPath(
  fileName: string,
  options: { folderName?: string; subDir?: string },
): string {
  if (!options.folderName) return fileName;
  return [options.folderName, ...(options.subDir?.split("/") ?? []), fileName].join(" / ");
}

export function buildDownloadFileName(
  track: Pick<Track, "title" | "artists" | "album">,
  options: {
    preset: NamingPresetId;
    customTemplate: string;
    level: NeteaseAudioLevel;
    extension?: string;
  },
): string {
  const base = buildDownloadBaseName(track, options);
  const ext = (options.extension || expectedExtensionForLevel(options.level))
    .replace(/^\.+/, "")
    .toLowerCase();
  return `${base}.${ext}`;
}
