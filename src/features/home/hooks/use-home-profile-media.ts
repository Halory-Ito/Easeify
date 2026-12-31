import { useEffect, useState } from "react";
import {
  areBlobsIdentical,
  HOME_AVATAR_CACHE_KEY,
  HOME_REMOTE_BANNER_CACHE_KEY,
} from "@/features/home/utils/home-profile-cache";
import { getEaseifyDb } from "@/lib/db/db";
import type { NeteaseUserProfileDTO } from "@/lib/netease";
import { base64ToBlob, scraperClient } from "@/lib/scraper/client";

interface MemoryMediaEntry {
  uid: string;
  sourceUrl: string;
  objectUrl: string;
}

const memoryMediaCache = new Map<string, MemoryMediaEntry>();
const revalidatedTokens = new Set<string>();
const inflightFetches = new Map<string, Promise<Blob | null>>();
let mediaFetchQueue: Promise<unknown> = Promise.resolve();

function encodeAssetTag(uid: string, sourceUrl: string): string {
  return `${uid}::${sourceUrl}`;
}

function decodeAssetTag(raw: string): { uid: string; sourceUrl: string } | null {
  const sep = raw.indexOf("::");
  if (sep <= 0) return null;
  return {
    uid: raw.slice(0, sep),
    sourceUrl: raw.slice(sep + 2),
  };
}

function scheduleRevoke(objectUrl: string): void {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

function setMemoryMedia(cacheKey: string, uid: string, sourceUrl: string, blob: Blob): string {
  const prev = memoryMediaCache.get(cacheKey);
  const objectUrl = URL.createObjectURL(blob);
  memoryMediaCache.set(cacheKey, { uid, sourceUrl, objectUrl });
  if (prev && prev.objectUrl !== objectUrl) {
    scheduleRevoke(prev.objectUrl);
  }
  return objectUrl;
}

function clearMemoryMedia(cacheKey: string): void {
  const prev = memoryMediaCache.get(cacheKey);
  if (!prev) return;
  memoryMediaCache.delete(cacheKey);
  scheduleRevoke(prev.objectUrl);
}

async function preloadImage(url: string): Promise<void> {
  if (typeof Image === "undefined") return;
  const img = new Image();
  img.src = url;
  await img.decode();
}

function fetchRemoteImageBlob(remoteUrl: string): Promise<Blob | null> {
  const existing = inflightFetches.get(remoteUrl);
  if (existing) return existing;

  const task = mediaFetchQueue
    .catch(() => {})
    .then(() => scraperClient.fetchImage(remoteUrl))
    .then((payload) => (payload ? base64ToBlob(payload.base64, payload.mimeType) : null))
    .catch(() => null)
    .finally(() => {
      inflightFetches.delete(remoteUrl);
    });

  mediaFetchQueue = task;
  inflightFetches.set(remoteUrl, task);
  return task;
}

export async function clearCachedHomeProfileMedia(): Promise<void> {
  clearMemoryMedia(HOME_AVATAR_CACHE_KEY);
  clearMemoryMedia(HOME_REMOTE_BANNER_CACHE_KEY);
  for (const token of Array.from(revalidatedTokens)) {
    if (
      token.startsWith(`${HOME_AVATAR_CACHE_KEY}::`) ||
      token.startsWith(`${HOME_REMOTE_BANNER_CACHE_KEY}::`)
    ) {
      revalidatedTokens.delete(token);
    }
  }

  const db = getEaseifyDb();
  if (!db) return;
  try {
    await db.appAssets.bulkDelete([HOME_AVATAR_CACHE_KEY, HOME_REMOTE_BANNER_CACHE_KEY]);
  } catch {
    // Ignore cleanup errors.
  }
}

function useCachedRemoteMedia(
  cacheKey: string,
  uid: string | undefined,
  remoteUrl: string | undefined,
  enabled: boolean,
  canRevalidate: boolean,
  refreshRevision: number,
): string | null {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    const entry = memoryMediaCache.get(cacheKey);
    return entry && uid && entry.uid === uid ? entry.objectUrl : null;
  });

  useEffect(() => {
    if (!enabled || !uid) return;

    const activeUid = uid;
    let active = true;

    async function loadAndRevalidate() {
      const db = getEaseifyDb();

      if (!remoteUrl) {
        clearMemoryMedia(cacheKey);
        if (active) setResolvedUrl(null);
        if (db) {
          await db.appAssets.delete(cacheKey).catch(() => {});
        }
        return;
      }

      // 1. Display cached image first for the same account (memory -> IndexedDB -> remote URL)
      const inMemory = memoryMediaCache.get(cacheKey);
      const validInMemory = inMemory && inMemory.uid === activeUid ? inMemory : null;
      if (inMemory && !validInMemory) {
        clearMemoryMedia(cacheKey);
      }

      let cachedBlob: Blob | null = null;
      let cachedSourceUrl: string | undefined;

      if (db) {
        try {
          const asset = await db.appAssets.get(cacheKey);
          const tag = asset?.name ? decodeAssetTag(asset.name) : null;
          if (asset?.blob && tag && tag.uid === activeUid) {
            cachedBlob = asset.blob;
            cachedSourceUrl = tag.sourceUrl;
          }
        } catch {
          // Ignore IndexedDB read failures and fall back to remote URL.
        }
      }

      if (!active) return;

      let currentDisplayUrl: string | null = validInMemory?.objectUrl ?? null;
      if (!currentDisplayUrl && cachedBlob) {
        currentDisplayUrl = setMemoryMedia(
          cacheKey,
          activeUid,
          cachedSourceUrl ?? remoteUrl,
          cachedBlob,
        );
      }

      if (currentDisplayUrl) {
        setResolvedUrl(currentDisplayUrl);
      } else {
        setResolvedUrl(remoteUrl);
      }

      // 2. Wait until profile fetch has settled before running silent image fetch
      //    so background revalidation never competes for startup HTTP/1.1 slots.
      if (!canRevalidate) return;

      const token = `${cacheKey}::${activeUid}::${remoteUrl}::${refreshRevision}`;
      if (revalidatedTokens.has(token) && cachedBlob && cachedSourceUrl === remoteUrl) {
        return;
      }

      const freshBlob = await fetchRemoteImageBlob(remoteUrl);
      if (!active || !freshBlob) return;

      revalidatedTokens.add(token);

      const unchanged =
        cachedBlob !== null &&
        cachedSourceUrl === remoteUrl &&
        (await areBlobsIdentical(cachedBlob, freshBlob));

      if (!active) return;

      if (unchanged && currentDisplayUrl) {
        return;
      }

      if (db) {
        try {
          await db.appAssets.put({
            key: cacheKey,
            name: encodeAssetTag(activeUid, remoteUrl),
            blob: freshBlob,
            mimeType: freshBlob.type || "image/jpeg",
            updatedAt: Date.now(),
          });
        } catch {
          // Keep in-memory cache working even if IndexedDB write fails.
        }
      }

      if (!active) return;

      const nextObjectUrl = URL.createObjectURL(freshBlob);
      await preloadImage(nextObjectUrl).catch(() => {});

      if (!active) {
        URL.revokeObjectURL(nextObjectUrl);
        return;
      }

      const prev = memoryMediaCache.get(cacheKey);
      memoryMediaCache.set(cacheKey, {
        uid: activeUid,
        sourceUrl: remoteUrl,
        objectUrl: nextObjectUrl,
      });
      setResolvedUrl(nextObjectUrl);
      if (prev && prev.objectUrl !== nextObjectUrl) {
        scheduleRevoke(prev.objectUrl);
      }
    }

    void loadAndRevalidate();

    return () => {
      active = false;
    };
  }, [cacheKey, uid, remoteUrl, enabled, canRevalidate, refreshRevision]);

  if (!enabled || !uid) return null;
  return resolvedUrl;
}

export function useHomeProfileMedia(params: {
  profile: NeteaseUserProfileDTO | null;
  ready: boolean;
  canRevalidate: boolean;
  hasCustomBanner: boolean;
  refreshRevision: number;
}): {
  avatarUrl: string | null;
  remoteBannerUrl: string | null;
} {
  const { profile, ready, canRevalidate, hasCustomBanner, refreshRevision } = params;

  const avatarUrl = useCachedRemoteMedia(
    HOME_AVATAR_CACHE_KEY,
    profile?.uid,
    profile?.avatarUrl,
    ready && Boolean(profile),
    canRevalidate,
    refreshRevision,
  );

  const remoteBannerUrl = useCachedRemoteMedia(
    HOME_REMOTE_BANNER_CACHE_KEY,
    profile?.uid,
    profile?.backgroundUrl,
    ready && Boolean(profile) && !hasCustomBanner,
    canRevalidate,
    refreshRevision,
  );

  return {
    avatarUrl,
    remoteBannerUrl,
  };
}
