import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { AlbumSummary, ArtistSummary } from "@/features/catalog/utils/catalog-utils";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import {
  useNeteaseSession,
  useMatchedTracks,
} from "@/features/netease/hooks/use-home-recommendations";
import { neteaseKeys, albumOptions } from "@/features/netease/queries/netease-queries";
import { resolvePlayableTrack } from "@/features/netease/utils/online-track";

import { useAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";
import type { Track } from "@/lib/db/db";
import { type NeteaseAlbumDTO, type NeteaseArtistDTO, neteaseClient } from "@/lib/netease";
import { getFreshnessPolicy } from "@/lib/query-freshness";

const PAGE_SIZE = 20;

export const SEARCH_SCOPES = ["online", "local"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

export const SEARCH_TYPES = ["tracks", "artists", "albums"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export interface SearchTrackItem {
  track: Track;
  isLocalMatch: boolean;
}

export type SelectedOnlineEntity =
  | { kind: "artist"; artist: NeteaseArtistDTO }
  | { kind: "album"; album: NeteaseAlbumDTO }
  | null;

export function filterLocalTracks(tracks: Track[], keyword: string): Track[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return [];
  return tracks.filter(
    (track) =>
      track.title.toLowerCase().includes(q) ||
      track.artists.some((artist) => artist.toLowerCase().includes(q)) ||
      track.album.toLowerCase().includes(q),
  );
}

export function filterLocalArtists(artists: ArtistSummary[], keyword: string): ArtistSummary[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return [];
  return artists.filter((artist) => artist.name.toLowerCase().includes(q));
}

export function filterLocalAlbums(albums: AlbumSummary[], keyword: string): AlbumSummary[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return [];
  return albums.filter(
    (album) =>
      album.name.toLowerCase().includes(q) ||
      album.artists.some((artist) => artist.toLowerCase().includes(q)),
  );
}

export function useMusicSearch(params: {
  initialQuery: string;
  scope: SearchScope;
  type: SearchType;
  onSyncQuery: (next: string) => void;
}) {
  const { initialQuery, scope, type, onSyncQuery } = params;
  const [input, setInput] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery.trim());
  const [selectedEntity, setSelectedEntity] = useState<SelectedOnlineEntity>(null);

  const { localTracks, artists: allLocalArtists, albums: allLocalAlbums } = useLibrarySession();
  const matchedLocal = useMatchedTracks();
  const session = useNeteaseSession();
  const client = useQueryClient();
  const { settings: audioSource } = useAudioSourceSettings();
  const { cookie, sessionId, ready } = session;

  useEffect(() => {
    setInput(initialQuery);
    setSubmitted(initialQuery.trim());
    setSelectedEntity(null);
  }, [initialQuery, scope, type]);

  useEffect(() => {
    const trimmed = input.trim();
    if (trimmed === submitted) return;
    const timer = window.setTimeout(() => {
      setSubmitted(trimmed);
      setSelectedEntity(null);
      onSyncQuery(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [input, submitted, onSyncQuery]);

  const submitNow = (raw = input) => {
    const trimmed = raw.trim();
    setSubmitted(trimmed);
    setSelectedEntity(null);
    onSyncQuery(trimmed);
  };

  const clear = () => {
    setInput("");
    setSubmitted("");
    setSelectedEntity(null);
    onSyncQuery("");
  };

  const onlineTracksQuery = useInfiniteQuery({
    queryKey: [...neteaseKeys.search(submitted), "tracks", sessionId],
    enabled: ready && scope === "online" && type === "tracks" && submitted.length > 0,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      neteaseClient.searchTracks({
        keyword: submitted,
        limit: PAGE_SIZE,
        offset: pageParam,
        cookie: cookie || undefined,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.tracks.length, 0);
      if (lastPage.tracks.length === 0 || loaded >= lastPage.total) return undefined;
      return loaded;
    },
    ...getFreshnessPolicy("STANDARD"),
    retry: false,
  });

  const onlineArtistsQuery = useInfiniteQuery({
    queryKey: [...neteaseKeys.search(submitted), "artists", sessionId],
    enabled: ready && scope === "online" && type === "artists" && submitted.length > 0,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      neteaseClient.searchArtists({
        keyword: submitted,
        limit: PAGE_SIZE,
        offset: pageParam,
        cookie: cookie || undefined,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.artists.length, 0);
      if (lastPage.artists.length === 0 || loaded >= lastPage.total) return undefined;
      return loaded;
    },
    ...getFreshnessPolicy("STANDARD"),
    retry: false,
  });

  const onlineAlbumsQuery = useInfiniteQuery({
    queryKey: [...neteaseKeys.search(submitted), "albums", sessionId],
    enabled: ready && scope === "online" && type === "albums" && submitted.length > 0,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      neteaseClient.searchAlbums({
        keyword: submitted,
        limit: PAGE_SIZE,
        offset: pageParam,
        cookie: cookie || undefined,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.albums.length, 0);
      if (lastPage.albums.length === 0 || loaded >= lastPage.total) return undefined;
      return loaded;
    },
    ...getFreshnessPolicy("STANDARD"),
    retry: false,
  });

  const entityDetailQuery = useQuery({
    queryKey: [
      ...neteaseKeys.all,
      "search-entity",
      selectedEntity?.kind ?? "",
      selectedEntity?.kind === "artist"
        ? selectedEntity.artist.id
        : selectedEntity?.kind === "album"
          ? selectedEntity.album.id
          : "",
      sessionId,
    ],
    enabled: ready && Boolean(selectedEntity),
    queryFn: async () => {
      if (!selectedEntity) return [];
      if (selectedEntity.kind === "artist") {
        return neteaseClient.getArtistTopSongs(selectedEntity.artist.id, {
          cookie: cookie || undefined,
        });
      }
      const res = await client.fetchQuery(albumOptions(selectedEntity.album.id, session));
      return res.tracks;
    },
    ...getFreshnessPolicy("LONG"),
    retry: false,
  });

  const onlineTrackItems = useMemo<SearchTrackItem[]>(() => {
    const seen = new Set<string>();
    const items: SearchTrackItem[] = [];
    for (const page of onlineTracksQuery.data?.pages ?? []) {
      for (const dto of page.tracks) {
        if (seen.has(dto.id)) continue;
        seen.add(dto.id);
        items.push(resolvePlayableTrack(dto, matchedLocal, audioSource.preferLocal));
      }
    }
    return items;
  }, [onlineTracksQuery.data, matchedLocal, audioSource.preferLocal]);

  const onlineArtists = useMemo<NeteaseArtistDTO[]>(() => {
    const seen = new Set<string>();
    const list: NeteaseArtistDTO[] = [];
    for (const page of onlineArtistsQuery.data?.pages ?? []) {
      for (const artist of page.artists) {
        if (seen.has(artist.id)) continue;
        seen.add(artist.id);
        list.push(artist);
      }
    }
    return list;
  }, [onlineArtistsQuery.data]);

  const onlineAlbums = useMemo<NeteaseAlbumDTO[]>(() => {
    const seen = new Set<string>();
    const list: NeteaseAlbumDTO[] = [];
    for (const page of onlineAlbumsQuery.data?.pages ?? []) {
      for (const album of page.albums) {
        if (seen.has(album.id)) continue;
        seen.add(album.id);
        list.push(album);
      }
    }
    return list;
  }, [onlineAlbumsQuery.data]);

  const selectedEntityItems = useMemo<SearchTrackItem[]>(
    () =>
      (entityDetailQuery.data ?? []).map((dto) =>
        resolvePlayableTrack(dto, matchedLocal, audioSource.preferLocal),
      ),
    [entityDetailQuery.data, matchedLocal, audioSource.preferLocal],
  );

  const localTrackItems = useMemo<SearchTrackItem[]>(
    () =>
      filterLocalTracks(localTracks, submitted).map((track) => ({
        track,
        isLocalMatch: true,
      })),
    [localTracks, submitted],
  );

  const localArtists = useMemo(
    () => filterLocalArtists(allLocalArtists, submitted),
    [allLocalArtists, submitted],
  );

  const localAlbums = useMemo(
    () => filterLocalAlbums(allLocalAlbums, submitted),
    [allLocalAlbums, submitted],
  );

  return {
    input,
    setInput,
    keyword: submitted,
    submitNow,
    clear,
    onlineTrackItems,
    onlineTracksQuery,
    onlineArtists,
    onlineArtistsQuery,
    onlineAlbums,
    onlineAlbumsQuery,
    localTrackItems,
    localArtists,
    localAlbums,
    selectedEntity,
    setSelectedEntity,
    selectedEntityItems,
    entityDetailQuery,
  };
}
