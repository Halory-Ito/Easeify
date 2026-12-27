import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useMemo } from "react";
import { buildLikedEntityKey, type LikedEntityInput } from "@/features/liked/utils/liked-entities";
import { getEaseifyDb, type LikedEntityRecord } from "@/lib/db/db";

export function useLikedEntities(): {
  artists: LikedEntityRecord[];
  albums: LikedEntityRecord[];
  all: LikedEntityRecord[];
  isLoading: boolean;
} {
  const all = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    return db.likedEntities.orderBy("likedAt").reverse().toArray();
  }, []);

  const { artists, albums } = useMemo(() => {
    const artistList: LikedEntityRecord[] = [];
    const albumList: LikedEntityRecord[] = [];
    for (const item of all ?? []) {
      if (item.kind === "artist") artistList.push(item);
      else albumList.push(item);
    }
    return { artists: artistList, albums: albumList };
  }, [all]);

  return {
    artists,
    albums,
    all: all ?? [],
    isLoading: all === undefined,
  };
}

export function useIsEntityLiked(
  input: Pick<LikedEntityInput, "kind" | "source" | "name" | "artist" | "providerId"> | null,
): boolean {
  const key = input ? buildLikedEntityKey(input) : null;
  const liked = useLiveQuery(async () => {
    if (!key) return false;
    const db = getEaseifyDb();
    if (!db) return false;
    return Boolean(await db.likedEntities.get(key));
  }, [key]);
  return liked ?? false;
}

export function useLikedEntityActions() {
  const toggleLikeEntity = useCallback(async (input: LikedEntityInput) => {
    const db = getEaseifyDb();
    if (!db) return;
    const key = buildLikedEntityKey(input);
    const existing = await db.likedEntities.get(key);
    if (existing) {
      await db.likedEntities.delete(key);
    } else {
      await db.likedEntities.put({
        key,
        kind: input.kind,
        source: input.source,
        name: input.name.trim(),
        artist: input.artist?.trim() || undefined,
        providerId: input.providerId?.trim() || undefined,
        coverUrl: input.coverUrl,
        coverTrackId: input.coverTrackId,
        likedAt: Date.now(),
      });
    }
  }, []);

  const unlikeEntityByKey = useCallback(async (key: string) => {
    const db = getEaseifyDb();
    if (!db) return;
    await db.likedEntities.delete(key);
  }, []);

  return {
    toggleLikeEntity,
    unlikeEntityByKey,
  };
}
