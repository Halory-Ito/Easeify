import type { NeteaseUserProfileDTO } from "@/lib/netease";

export const HOME_PROFILE_CACHE_KEY = "easeify:home-profile-cache";
export const HOME_AVATAR_CACHE_KEY = "easeify:home-profile-avatar-cache";
export const HOME_REMOTE_BANNER_CACHE_KEY = "easeify:home-profile-banner-cache";

interface CachedHomeProfileRecord {
  cookieHash: string;
  profile: NeteaseUserProfileDTO;
  cachedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Computes a deterministic non-secret fingerprint for binding cached profile data
 * to the active Netease cookie without duplicating the raw credential in storage.
 */
export function hashCookieKey(cookie: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < cookie.length; i += 1) {
    const code = cookie.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function sanitizeCachedNeteaseImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const httpsUrl = raw.trim().replace(/^http:/i, "https:");
  return /^https:\/\/[\w.-]+\.(?:music\.)?126\.net\//i.test(httpsUrl) ? httpsUrl : undefined;
}

function parseProfileDto(raw: unknown): NeteaseUserProfileDTO | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.uid !== "string" || !/^[1-9]\d*$/.test(raw.uid)) return null;
  if (typeof raw.nickname !== "string" || !raw.nickname.trim()) return null;

  const signature =
    typeof raw.signature === "string" && raw.signature.trim() ? raw.signature.trim() : undefined;
  const level =
    typeof raw.level === "number" && Number.isInteger(raw.level) && raw.level >= 0
      ? raw.level
      : undefined;
  const listenSongs =
    typeof raw.listenSongs === "number" && Number.isInteger(raw.listenSongs) && raw.listenSongs >= 0
      ? raw.listenSongs
      : undefined;

  return {
    uid: raw.uid,
    nickname: raw.nickname.trim(),
    avatarUrl: sanitizeCachedNeteaseImageUrl(raw.avatarUrl),
    backgroundUrl: sanitizeCachedNeteaseImageUrl(raw.backgroundUrl),
    signature,
    level,
    listenSongs,
  };
}

export function parseCachedHomeProfile(
  raw: string | null,
  cookie: string,
): NeteaseUserProfileDTO | null {
  if (!raw || !cookie) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.cookieHash !== hashCookieKey(cookie)) return null;
    return parseProfileDto(parsed.profile);
  } catch {
    return null;
  }
}

export function serializeCachedHomeProfile(
  cookie: string,
  profile: NeteaseUserProfileDTO,
  cachedAt = Date.now(),
): string {
  const payload: CachedHomeProfileRecord = {
    cookieHash: hashCookieKey(cookie),
    profile,
    cachedAt,
  };
  return JSON.stringify(payload);
}

export function readCachedHomeProfile(cookie: string): NeteaseUserProfileDTO | null {
  if (typeof window === "undefined" || !cookie) return null;
  try {
    return parseCachedHomeProfile(window.localStorage.getItem(HOME_PROFILE_CACHE_KEY), cookie);
  } catch {
    return null;
  }
}

export function writeCachedHomeProfile(cookie: string, profile: NeteaseUserProfileDTO): void {
  if (typeof window === "undefined" || !cookie) return;
  try {
    window.localStorage.setItem(
      HOME_PROFILE_CACHE_KEY,
      serializeCachedHomeProfile(cookie, profile),
    );
  } catch {
    // Ignore storage quota or restricted-environment errors.
  }
}

export function clearCachedHomeProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HOME_PROFILE_CACHE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export async function areBlobsIdentical(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size || a.type !== b.type) return false;
  const [bufA, bufB] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
  const viewA = new Uint8Array(bufA);
  const viewB = new Uint8Array(bufB);
  for (let i = 0; i < viewA.length; i += 1) {
    if (viewA[i] !== viewB[i]) return false;
  }
  return true;
}
