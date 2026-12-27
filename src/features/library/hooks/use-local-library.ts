import { useLiveQuery } from "dexie-react-hooks";
import { useLocalTracks } from "@/features/local-music/hooks/use-local-music";
import { resolvePlaylistTracks } from "@/features/local-music/utils/track-variants";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  canMoveFolder,
  getDescendantFolderIds,
  getFolderBreadcrumbs,
} from "@/features/library/utils/folder-tree";
import { getEaseifyDb, type Playlist, type PlaylistFolder, type Track } from "@/lib/db/db";

export function useLocalPlaylists(): {
  playlists: Playlist[];
  isLoading: boolean;
} {
  const playlists = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    return db.playlists.orderBy("updatedAt").reverse().toArray();
  }, []);

  return {
    playlists: playlists ?? [],
    isLoading: playlists === undefined,
  };
}

export function usePlaylistFolders(): {
  folders: PlaylistFolder[];
  isLoading: boolean;
} {
  const folders = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    return db.playlistFolders.orderBy("updatedAt").reverse().toArray();
  }, []);

  return {
    folders: folders ?? [],
    isLoading: folders === undefined,
  };
}

export function usePlaylistFolderDetail(folderId: string): {
  folder: PlaylistFolder | null;
  breadcrumbs: PlaylistFolder[];
  childFolders: PlaylistFolder[];
  childPlaylists: Playlist[];
  isLoading: boolean;
} {
  const result = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) {
      return {
        folder: null,
        breadcrumbs: [] as PlaylistFolder[],
        childFolders: [] as PlaylistFolder[],
        childPlaylists: [] as Playlist[],
      };
    }

    const [allFolders, allPlaylists] = await Promise.all([
      db.playlistFolders.orderBy("updatedAt").reverse().toArray(),
      db.playlists.orderBy("updatedAt").reverse().toArray(),
    ]);

    const folder = allFolders.find((item) => item.id === folderId) ?? null;
    if (!folder) {
      return {
        folder: null,
        breadcrumbs: [] as PlaylistFolder[],
        childFolders: [] as PlaylistFolder[],
        childPlaylists: [] as Playlist[],
      };
    }

    const breadcrumbs = getFolderBreadcrumbs(allFolders, folderId);
    const childFolders = allFolders.filter((item) => item.parentId === folderId);
    const childPlaylists = allPlaylists.filter((item) => item.folderId === folderId);

    return { folder, breadcrumbs, childFolders, childPlaylists };
  }, [folderId]);

  return {
    folder: result?.folder ?? null,
    breadcrumbs: result?.breadcrumbs ?? [],
    childFolders: result?.childFolders ?? [],
    childPlaylists: result?.childPlaylists ?? [],
    isLoading: result === undefined,
  };
}

export function useLocalPlaylist(playlistId: string): {
  playlist: Playlist | null;
  breadcrumbs: PlaylistFolder[];
  tracks: Track[];
  localTracks: Track[];
  storedIds: Map<string, string>;
  isLoading: boolean;
} {
  const { tracks: localTracks, isLoading: loadingLocal } = useLocalTracks();
  const result = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) {
      return {
        playlist: null,
        breadcrumbs: [] as PlaylistFolder[],
        tracks: [] as Track[],
      };
    }

    const [playlist, allFolders] = await Promise.all([
      db.playlists.get(playlistId),
      db.playlistFolders.toArray(),
    ]);

    if (!playlist) {
      return {
        playlist: null,
        breadcrumbs: [] as PlaylistFolder[],
        tracks: [] as Track[],
      };
    }

    const breadcrumbs = getFolderBreadcrumbs(allFolders, playlist.folderId);
    const links = await db.playlistTracks.where("playlistId").equals(playlistId).sortBy("position");
    const trackIds = links.map((item) => item.trackId);
    const tracks = (await db.tracks.bulkGet(trackIds)).filter(
      (item): item is Track => item !== undefined,
    );

    return { playlist, breadcrumbs, tracks };
  }, [playlistId]);

  const resolved = useMemo(
    () => resolvePlaylistTracks(result?.tracks ?? [], localTracks),
    [result?.tracks, localTracks],
  );
  return {
    playlist: result?.playlist ?? null,
    breadcrumbs: result?.breadcrumbs ?? [],
    ...resolved,
    localTracks,
    isLoading: result === undefined || loadingLocal,
  };
}

export function useFolderCoverUrl(folderId: string, hasCustomCover?: boolean) {
  const latest = useLiveQuery(async () => {
    if (hasCustomCover) return null;
    const db = getEaseifyDb();
    if (!db) return null;
    const playlists = await db.playlists.where("folderId").equals(folderId).sortBy("updatedAt");
    return playlists.at(-1);
  }, [folderId, hasCustomCover]);

  return usePlaylistCoverUrl(
    hasCustomCover ? folderId : latest?.id,
    hasCustomCover || latest?.hasCover,
    hasCustomCover ? undefined : latest?.coverUrl,
  );
}

export function usePlaylistCoverUrl(
  playlistId?: string,
  hasCustomCover?: boolean,
  remoteCoverUrl?: string,
): string | null {
  const coverSource = useLiveQuery(async () => {
    if (!playlistId) return null;
    if (remoteCoverUrl) return { kind: "url" as const, url: remoteCoverUrl };

    const db = getEaseifyDb();
    if (!db) return null;

    if (hasCustomCover) {
      const custom = await db.covers.get(playlistId);
      if (custom?.blob) {
        return { kind: "blob" as const, blob: custom.blob };
      }
    }

    // Fall back to the first track's cover when no custom cover is set
    const links = await db.playlistTracks.where("playlistId").equals(playlistId).sortBy("position");
    const firstLink = links[0];
    if (!firstLink) return null;

    const firstTrack = await db.tracks.get(firstLink.trackId);
    if (!firstTrack) return null;
    if (firstTrack.coverUrl) {
      return { kind: "url" as const, url: firstTrack.coverUrl };
    }
    if (firstTrack.hasCover) {
      const trackCover = await db.covers.get(firstTrack.id);
      if (trackCover?.blob) {
        return { kind: "blob" as const, blob: trackCover.blob };
      }
    }
    return null;
  }, [playlistId, hasCustomCover, remoteCoverUrl]);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!coverSource || coverSource.kind !== "blob") {
      setBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverSource.blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [coverSource]);

  if (!coverSource) return null;
  return coverSource.kind === "url" ? coverSource.url : blobUrl;
}

export function useLikedTrackIds(): Set<string> {
  const ids = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return new Set<string>();
    const tracks = await db.tracks.toArray();
    const set = new Set<string>();
    for (const track of tracks) {
      if (track.liked) set.add(track.id);
    }
    return set;
  }, []);
  return ids ?? EMPTY_STRING_SET;
}

const EMPTY_STRING_SET = new Set<string>();

export function useIsTrackLiked(trackId?: string): boolean {
  const liked = useLiveQuery(async () => {
    if (!trackId) return false;
    const db = getEaseifyDb();
    if (!db) return false;
    return Boolean((await db.tracks.get(trackId))?.liked);
  }, [trackId]);
  return liked ?? false;
}

export function useLikedTracks(): {
  tracks: Track[];
  storedIds: Map<string, string>;
  isLoading: boolean;
} {
  const { tracks: localTracks, isLoading: loadingLocal } = useLocalTracks();
  const rawLiked = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    const all = await db.tracks.orderBy("addedAt").reverse().toArray();
    return all.filter((track) => track.liked);
  }, []);

  const resolved = useMemo(
    () => resolvePlaylistTracks(rawLiked ?? [], localTracks),
    [rawLiked, localTracks],
  );

  return {
    ...resolved,
    isLoading: rawLiked === undefined || loadingLocal,
  };
}

export interface CreateFolderInput {
  name: string;
  description?: string;
  parentId?: string;
  coverBlob?: Blob;
}

export interface UpdateFolderInput {
  name: string;
  description?: string;
  parentId?: string;
  /** `Blob` replaces cover, `null` clears cover, `undefined` keeps existing */
  coverBlob?: Blob | null;
}

export interface CreatePlaylistInput {
  name: string;
  description?: string;
  folderId?: string;
  coverBlob?: Blob;
}

export interface UpdatePlaylistInput {
  name: string;
  description?: string;
  folderId?: string;
  /** `Blob` replaces cover, `null` clears cover, `undefined` keeps existing */
  coverBlob?: Blob | null;
}

export function useLibraryActions() {
  const createFolder = useCallback(async (input: CreateFolderInput) => {
    const db = getEaseifyDb();
    if (!db) return null;
    const now = Date.now();
    const id = `folder-${crypto.randomUUID()}`;
    const folder: PlaylistFolder = {
      id,
      name: input.name.trim() || "未命名文件夹",
      description: input.description?.trim() || undefined,
      parentId: input.parentId || undefined,
      hasCover: Boolean(input.coverBlob),
      createdAt: now,
      updatedAt: now,
    };

    await db.transaction("rw", [db.playlistFolders, db.covers], async () => {
      await db.playlistFolders.add(folder);
      if (input.coverBlob) {
        await db.covers.put({
          trackId: id,
          blob: input.coverBlob,
          mimeType: input.coverBlob.type || "image/jpeg",
          updatedAt: now,
        });
      }
    });

    return folder;
  }, []);

  const updateFolder = useCallback(async (folderId: string, input: UpdateFolderInput) => {
    const db = getEaseifyDb();
    if (!db) return;

    await db.transaction("rw", [db.playlistFolders, db.covers], async () => {
      const existing = await db.playlistFolders.get(folderId);
      if (!existing) return;

      const allFolders = await db.playlistFolders.toArray();
      const nextParentId = input.parentId || undefined;
      const safeParentId = canMoveFolder(allFolders, folderId, nextParentId)
        ? nextParentId
        : existing.parentId;

      const now = Date.now();
      let hasCover = existing.hasCover;
      if (input.coverBlob instanceof Blob) {
        await db.covers.put({
          trackId: folderId,
          blob: input.coverBlob,
          mimeType: input.coverBlob.type || "image/jpeg",
          updatedAt: now,
        });
        hasCover = true;
      } else if (input.coverBlob === null) {
        await db.covers.delete(folderId);
        hasCover = false;
      }

      await db.playlistFolders.update(folderId, {
        name: input.name.trim() || existing.name,
        description: input.description?.trim() || undefined,
        parentId: safeParentId,
        hasCover,
        updatedAt: now,
      });
    });
  }, []);

  /**
   * Deletes a folder and all of its nested subfolders, moving any contained playlists
   * safely up to the deleted folder's parent (or root) so curated playlists are never lost.
   */
  const deleteFolder = useCallback(async (folderId: string) => {
    const db = getEaseifyDb();
    if (!db) return;

    await db.transaction("rw", [db.playlistFolders, db.playlists, db.covers], async () => {
      const allFolders = await db.playlistFolders.toArray();
      const target = allFolders.find((item) => item.id === folderId);
      if (!target) return;

      const idsToDelete = Array.from(getDescendantFolderIds(allFolders, folderId));
      const fallbackParentId = target.parentId;

      const affectedPlaylists = await db.playlists.where("folderId").anyOf(idsToDelete).toArray();
      const now = Date.now();
      for (const playlist of affectedPlaylists) {
        await db.playlists.update(playlist.id, {
          folderId: fallbackParentId,
          updatedAt: now,
        });
      }

      await db.playlistFolders.bulkDelete(idsToDelete);
      await db.covers.bulkDelete(idsToDelete);
    });
  }, []);

  const createPlaylist = useCallback(
    async (nameOrInput: string | CreatePlaylistInput, description?: string) => {
      const db = getEaseifyDb();
      if (!db) return null;

      const input: CreatePlaylistInput =
        typeof nameOrInput === "string" ? { name: nameOrInput, description } : nameOrInput;

      const now = Date.now();
      const id = `local-${crypto.randomUUID()}`;
      const playlist: Playlist = {
        id,
        name: input.name.trim() || "未命名歌单",
        description: input.description?.trim() || undefined,
        folderId: input.folderId || undefined,
        hasCover: Boolean(input.coverBlob),
        source: "local",
        createdAt: now,
        updatedAt: now,
      };

      await db.transaction("rw", [db.playlists, db.covers], async () => {
        await db.playlists.add(playlist);
        if (input.coverBlob) {
          await db.covers.put({
            trackId: id,
            blob: input.coverBlob,
            mimeType: input.coverBlob.type || "image/jpeg",
            updatedAt: now,
          });
        }
      });

      return playlist;
    },
    [],
  );

  const updatePlaylist = useCallback(async (playlistId: string, input: UpdatePlaylistInput) => {
    const db = getEaseifyDb();
    if (!db) return;

    await db.transaction("rw", [db.playlists, db.covers], async () => {
      const existing = await db.playlists.get(playlistId);
      if (!existing) return;

      const now = Date.now();
      let hasCover = existing.hasCover;
      if (input.coverBlob instanceof Blob) {
        await db.covers.put({
          trackId: playlistId,
          blob: input.coverBlob,
          mimeType: input.coverBlob.type || "image/jpeg",
          updatedAt: now,
        });
        hasCover = true;
      } else if (input.coverBlob === null) {
        await db.covers.delete(playlistId);
        hasCover = false;
      }

      await db.playlists.update(playlistId, {
        name: input.name.trim() || existing.name,
        description: input.description?.trim() || undefined,
        folderId: input.folderId || undefined,
        hasCover,
        updatedAt: now,
      });
    });
  }, []);

  const deletePlaylist = useCallback(async (playlistId: string) => {
    const db = getEaseifyDb();
    if (!db) return;
    await db.transaction("rw", [db.playlists, db.playlistTracks, db.covers], async () => {
      await db.playlists.delete(playlistId);
      await db.playlistTracks.where("playlistId").equals(playlistId).delete();
      await db.covers.delete(playlistId);
    });
  }, []);

  const addTracksToPlaylist = useCallback(async (playlistId: string, trackIds: string[]) => {
    const db = getEaseifyDb();
    if (!db || trackIds.length === 0) return;

    await db.transaction("rw", [db.playlistTracks, db.playlists], async () => {
      const existingLinks = await db.playlistTracks
        .where("playlistId")
        .equals(playlistId)
        .toArray();
      const existingTrackIds = new Set(existingLinks.map((item) => item.trackId));
      let nextPosition = existingLinks.reduce((max, item) => Math.max(max, item.position), -1) + 1;
      const now = Date.now();

      const rowsToAdd = trackIds
        .filter((trackId) => !existingTrackIds.has(trackId))
        .map((trackId) => {
          const row = {
            playlistId,
            trackId,
            position: nextPosition,
            addedAt: now,
          };
          nextPosition += 1;
          return row;
        });

      if (rowsToAdd.length > 0) {
        await db.playlistTracks.bulkAdd(rowsToAdd);
        await db.playlists.update(playlistId, { updatedAt: now });
      }
    });
  }, []);

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track): Promise<boolean> => {
      const db = getEaseifyDb();
      if (!db) return false;

      let added = false;
      await db.transaction("rw", [db.tracks, db.playlistTracks, db.playlists], async () => {
        if (!(await db.playlists.get(playlistId))) throw new Error("歌单不存在");
        const now = Date.now();
        const existingTrack = await db.tracks.get(track.id);
        if (!existingTrack) {
          await db.tracks.put({
            ...track,
            addedAt: track.addedAt || now,
          });
        }

        const existingLinks = await db.playlistTracks
          .where("playlistId")
          .equals(playlistId)
          .toArray();
        if (existingLinks.some((item) => item.trackId === track.id)) {
          return;
        }

        const nextPosition =
          existingLinks.reduce((max, item) => Math.max(max, item.position), -1) + 1;
        await db.playlistTracks.add({
          playlistId,
          trackId: track.id,
          position: nextPosition,
          addedAt: now,
        });
        await db.playlists.update(playlistId, { updatedAt: now });
        added = true;
      });
      return added;
    },
    [],
  );

  const removeTrackFromPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    const db = getEaseifyDb();
    if (!db) return;

    await db.transaction("rw", [db.playlistTracks, db.playlists], async () => {
      await db.playlistTracks.where("[playlistId+trackId]").equals([playlistId, trackId]).delete();
      await db.playlists.update(playlistId, { updatedAt: Date.now() });
    });
  }, []);

  const toggleLikeTrack = useCallback(async (track: Track, linkedStoredId?: string) => {
    const db = getEaseifyDb();
    if (!db) return;
    await db.transaction("rw", db.tracks, async () => {
      const existing = await db.tracks.get(track.id);
      const linked =
        linkedStoredId && linkedStoredId !== track.id ? await db.tracks.get(linkedStoredId) : null;
      const currentlyLiked = Boolean(existing?.liked || linked?.liked);
      const nextLiked = !currentlyLiked;

      if (existing) {
        await db.tracks.update(track.id, { liked: nextLiked });
      } else if (nextLiked) {
        await db.tracks.add({ ...track, liked: true, addedAt: Date.now() });
      }

      if (linked) {
        await db.tracks.update(linked.id, { liked: nextLiked });
      }
    });
  }, []);

  return {
    createFolder,
    updateFolder,
    deleteFolder,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    addTracksToPlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    toggleLikeTrack,
  };
}
