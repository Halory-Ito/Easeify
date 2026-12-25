import { type IAudioMetadata, lyricsToLrc, parseBlob, selectCover } from "music-metadata";
import type { AudioQuality, Track } from "@/lib/db/db";
import { extractAudioQuality } from "@/features/local-music/utils/audio-quality";

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "flac",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "opus",
  "aiff",
  "aif",
  "wma",
  "webm",
  "alac",
]);

export interface ParsedLocalTrack {
  track: Track;
  coverBlob?: Blob;
  coverMimeType?: string;
  lyricsText?: string;
  audioQuality: AudioQuality;
}

export interface LocalFileEntry {
  file: File;
  fileHandle?: FileSystemFileHandle;
  relativePath?: string;
}

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : "";
}

export function stripFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx >= 0 ? fileName.slice(0, idx) : fileName;
}

export function isAudioFile(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  return AUDIO_EXTENSIONS.has(getFileExtension(file.name));
}

export function isLrcFile(file: File): boolean {
  return getFileExtension(file.name) === "lrc";
}

/**
 * Fallback parser when an audio file has no ID3/Vorbis title or artist tags.
 * Supports common `"Artist - Title"` naming patterns.
 */
export function parseTitleAndArtistFromFileName(fileName: string): {
  title: string;
  artists: string[];
} {
  const base = stripFileExtension(fileName).trim();
  const dashIndex = base.indexOf(" - ");
  if (dashIndex > 0) {
    const artistPart = base.slice(0, dashIndex).trim();
    const titlePart = base.slice(dashIndex + 3).trim();
    if (artistPart && titlePart) {
      const artists = artistPart
        .split(/[,、/&]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      return {
        title: titlePart,
        artists: artists.length > 0 ? artists : ["未知艺术家"],
      };
    }
  }
  return {
    title: base || "未知歌曲",
    artists: ["未知艺术家"],
  };
}

function extractArtists(metadata: IAudioMetadata, fallbackArtists: string[]): string[] {
  const fromCommon = metadata.common.artists?.filter((item) => item.trim().length > 0);
  if (fromCommon && fromCommon.length > 0) {
    return fromCommon.flatMap((entry) =>
      entry
        .split(/[;/、]+/)
        .map((part) => part.trim())
        .filter(Boolean),
    );
  }
  if (metadata.common.artist?.trim()) {
    const split = metadata.common.artist
      .split(/[;/、]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (split.length > 0) return split;
  }
  return fallbackArtists;
}

function extractEmbeddedLyrics(metadata: IAudioMetadata): string | undefined {
  const lyricsTags = metadata.common.lyrics;
  if (lyricsTags && lyricsTags.length > 0) {
    for (const tag of lyricsTags) {
      if (tag.syncText && tag.syncText.length > 0) {
        const lrc = lyricsToLrc(tag)?.trim();
        if (lrc) return lrc;
      }
      if (tag.text?.trim()) {
        return tag.text.trim();
      }
    }
  }

  // Fallback: inspect common native lyrics frames if `common.lyrics` wasn't populated
  for (const tagList of Object.values(metadata.native)) {
    for (const tag of tagList) {
      const id = tag.id.toUpperCase();
      if (
        id === "LYRICS" ||
        id === "UNSYNCEDLYRICS" ||
        id === "USLT" ||
        id === "©LYR" ||
        id === "TXXX:LYRICS"
      ) {
        if (typeof tag.value === "string" && tag.value.trim()) {
          return tag.value.trim();
        }
        if (
          typeof tag.value === "object" &&
          tag.value !== null &&
          "text" in tag.value &&
          typeof tag.value.text === "string" &&
          tag.value.text.trim()
        ) {
          return tag.value.text.trim();
        }
      }
    }
  }

  return undefined;
}

/**
 * Generates a deterministic ID for a local file so re-importing the same file updates
 * instead of duplicating it.
 */
export function buildLocalTrackIdFromMeta(
  name: string,
  size: number,
  lastModified: number,
): string {
  const fingerprint = `${name}::${size}::${lastModified}`;
  let hash = 2166136261;
  for (let i = 0; i < fingerprint.length; i += 1) {
    hash ^= fingerprint.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `local:${(hash >>> 0).toString(16)}`;
}

export function buildLocalTrackId(file: File): string {
  return buildLocalTrackIdFromMeta(file.name, file.size, file.lastModified);
}

/**
 * Parses a local audio `File` in the browser and extracts title, artists, album,
 * duration, embedded cover art, embedded/external lyrics, and audio quality metadata.
 */
export async function parseLocalAudioFile(
  file: File,
  externalLrcText?: string,
): Promise<ParsedLocalTrack> {
  const fallback = parseTitleAndArtistFromFileName(file.name);
  let metadata: IAudioMetadata | null = null;

  try {
    metadata = await parseBlob(file, { duration: true });
  } catch {
    metadata = null;
  }

  const title = metadata?.common.title?.trim() || fallback.title;
  const artists = metadata ? extractArtists(metadata, fallback.artists) : fallback.artists;
  const album = metadata?.common.album?.trim() || "未知专辑";
  const durationSec = metadata?.format.duration ?? 0;

  const audioQuality = extractAudioQuality(
    metadata?.format ?? { tagTypes: [], trackInfo: [] },
    file.name,
    file.size,
  );

  // Extract cover art
  const cover = metadata ? selectCover(metadata.common.picture) : null;
  let coverBlob: Blob | undefined;
  let coverMimeType: string | undefined;
  if (cover && cover.data.byteLength > 0) {
    coverMimeType = cover.format || "image/jpeg";
    const bytes = new Uint8Array(cover.data.byteLength);
    bytes.set(cover.data);
    coverBlob = new Blob([bytes], { type: coverMimeType });
  }

  // Prefer embedded synced/unsynced lyrics; fall back to matching external .lrc file
  const embeddedLyrics = metadata ? extractEmbeddedLyrics(metadata) : undefined;
  const lyricsText =
    embeddedLyrics && embeddedLyrics.includes("[")
      ? embeddedLyrics
      : externalLrcText?.trim() || embeddedLyrics;

  const id = buildLocalTrackId(file);
  const track: Track = {
    id,
    source: "local",
    sourceId: id,
    title,
    artists,
    album,
    hasCover: Boolean(coverBlob),
    hasLyrics: Boolean(lyricsText),
    durationSec,
    audioQuality,
    fileName: file.name,
    liked: false,
    addedAt: Date.now(),
  };

  return {
    track,
    coverBlob,
    coverMimeType,
    lyricsText,
    audioQuality,
  };
}

/**
 * Pairs audio files with matching `.lrc` files (same directory + base name, or same base name).
 */
export function pairAudioEntriesWithLrc(entries: LocalFileEntry[]): Array<{
  entry: LocalFileEntry;
  lrcFile?: File;
}> {
  const lrcByPath = new Map<string, File>();
  const lrcByBaseName = new Map<string, File>();
  const audioEntries: LocalFileEntry[] = [];

  for (const entry of entries) {
    if (isLrcFile(entry.file)) {
      const base = stripFileExtension(entry.file.name).toLowerCase();
      lrcByBaseName.set(base, entry.file);
      if (entry.relativePath) {
        const key = stripFileExtension(entry.relativePath).toLowerCase();
        lrcByPath.set(key, entry.file);
      }
    } else if (isAudioFile(entry.file)) {
      audioEntries.push(entry);
    }
  }

  return audioEntries.map((entry) => {
    const pathKey = entry.relativePath
      ? stripFileExtension(entry.relativePath).toLowerCase()
      : undefined;
    const baseKey = stripFileExtension(entry.file.name).toLowerCase();
    const lrcFile = (pathKey ? lrcByPath.get(pathKey) : undefined) ?? lrcByBaseName.get(baseKey);
    return { entry, lrcFile };
  });
}
