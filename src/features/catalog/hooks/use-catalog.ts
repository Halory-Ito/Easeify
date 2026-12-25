import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import {
  type AlbumDetail,
  type ArtistDetail,
  aggregateAlbums,
  aggregateArtists,
  buildAlbumDetail,
  buildArtistDetail,
} from "@/features/catalog/utils/catalog-utils";
import { getEaseifyDb } from "@/lib/db/db";

export function useCatalogOverview(enabled: boolean) {
  const tracks = useLiveQuery(async () => {
    if (!enabled) return undefined;
    const db = getEaseifyDb();
    if (!db) return [];
    return db.tracks.toArray();
  }, [enabled]);

  const localTracks = useMemo(
    () =>
      (tracks ?? [])
        .filter((track) => track.source === "local")
        .sort((a, b) => b.addedAt - a.addedAt),
    [tracks],
  );

  const artists = useMemo(() => aggregateArtists(tracks ?? []), [tracks]);
  const albums = useMemo(() => aggregateAlbums(tracks ?? []), [tracks]);

  return {
    localTracks,
    artists,
    albums,
    isLoading: tracks === undefined,
  };
}

export function useArtistDetail(artistName: string): {
  detail: ArtistDetail | null;
  isLoading: boolean;
} {
  const tracks = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    return db.tracks.toArray();
  }, []);

  const detail = useMemo(
    () => (tracks ? buildArtistDetail(tracks, artistName) : null),
    [tracks, artistName],
  );

  return {
    detail,
    isLoading: tracks === undefined,
  };
}

export function useAlbumDetail(
  albumName: string,
  artistFilter?: string,
): {
  detail: AlbumDetail | null;
  isLoading: boolean;
} {
  const tracks = useLiveQuery(async () => {
    const db = getEaseifyDb();
    if (!db) return [];
    return db.tracks.toArray();
  }, []);

  const detail = useMemo(
    () => (tracks ? buildAlbumDetail(tracks, albumName, artistFilter) : null),
    [tracks, albumName, artistFilter],
  );

  return {
    detail,
    isLoading: tracks === undefined,
  };
}
