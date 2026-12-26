import { LibraryHeader } from "./LibraryHeader";
import { libraryScrollRefs } from "../stores/library-tab-store";
import { PagedCardGrid } from "@/components/VirtualCardGrid";
import {
  AlbumGrid,
  ArtistGrid,
  ArtistCard,
  AlbumCard,
} from "@/features/catalog/components/CatalogGrids";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
const pageDepth = { artists: { current: 30 }, albums: { current: 30 } };

export function LibraryCatalog({ section }: { section: "artists" | "albums" }) {
  const { isLoading, artists, albums } = useLibrarySession();
  return (
    <>
      <LibraryHeader />
      <div ref={libraryScrollRefs[section]} className="min-h-0 flex-1 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-52 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive"
              />
            ))}
          </div>
        ) : section === "artists" ? (
          artists.length ? (
            <PagedCardGrid
              key="artists"
              items={artists}
              depth={pageDepth.artists}
              renderItem={(artist) => <ArtistCard key={artist.name} artist={artist} />}
            />
          ) : (
            <ArtistGrid artists={artists} />
          )
        ) : albums.length ? (
          <PagedCardGrid
            key="albums"
            items={albums}
            depth={pageDepth.albums}
            renderItem={(album) => <AlbumCard key={album.name} album={album} />}
          />
        ) : (
          <AlbumGrid albums={albums} />
        )}
      </div>
    </>
  );
}
