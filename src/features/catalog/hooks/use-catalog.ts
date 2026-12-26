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
import { mergeLocalTrackVariants } from "@/features/local-music/utils/track-variants";
import { getEaseifyDb } from "@/lib/db/db";

function useLocalCatalogTracks(enabled = true) {
  const tracks = useLiveQuery(async () => {
    if (!enabled) return undefined;
    const db = getEaseifyDb();
    if (!db) return [];
    return db.tracks.where("source").equals("local").toArray();
  }, [enabled]);

  return useMemo(() => (tracks ? mergeLocalTrackVariants(tracks) : undefined), [tracks]);
}

export function useCatalogOverview(enabled: boolean) {
  const tracks = useLocalCatalogTracks(enabled);
  const mergedTracks = useMemo(() => tracks ?? [], [tracks]);
  const localTracks = useMemo(
    () => [...mergedTracks].sort((a, b) => b.addedAt - a.addedAt),
    [mergedTracks],
  );

  const artists = useMemo(() => aggregateArtists(mergedTracks), [mergedTracks]);
  const albums = useMemo(() => aggregateAlbums(mergedTracks), [mergedTracks]);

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
  const tracks = useLocalCatalogTracks();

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
  const tracks = useLocalCatalogTracks();

  const detail = useMemo(
    () => (tracks ? buildAlbumDetail(tracks, albumName, artistFilter) : null),
    [tracks, albumName, artistFilter],
  );

  return {
    detail,
    isLoading: tracks === undefined,
  };
}
