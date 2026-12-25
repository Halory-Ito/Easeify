import { Link } from "@tanstack/react-router";
import { Disc3, UserRound } from "lucide-react";
import type { AlbumSummary, ArtistSummary } from "@/features/catalog/utils/catalog-utils";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import {
  buildAlbumCoverKey,
  buildArtistCoverKey,
  useAlbumProfile,
  useArtistProfile,
} from "@/features/scraper/hooks/use-metadata-scraper";

export interface ArtistGridProps {
  artists: ArtistSummary[];
}

function ArtistCard({ artist }: { artist: ArtistSummary }) {
  const { profile } = useArtistProfile(artist.name);
  const scrapedUrl = useTrackCoverUrl(
    profile ? buildArtistCoverKey(artist.name) : undefined,
    profile?.avatarUrl,
  );
  const fallbackUrl = useTrackCoverUrl(artist.coverTrackId, artist.coverUrl);
  const coverUrl = scrapedUrl ?? fallbackUrl;

  return (
    <Link
      to="/artist/$name"
      params={{ name: artist.name }}
      className="group flex flex-col rounded-[var(--radius-surface)] bg-bg-interactive p-3.5 transition-colors hover:bg-bg-card-elevated hover:shadow-[var(--shadow-medium)]"
    >
      <div className="mb-3 flex aspect-square w-full items-center justify-center overflow-hidden rounded-full bg-bg-card-mid shadow-[var(--shadow-medium)]">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={artist.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <UserRound className="h-12 w-12 text-text-muted" />
        )}
      </div>

      <p className="truncate text-[0.875rem] font-bold text-text-base">{artist.name}</p>
      <p className="mt-0.5 truncate text-[0.75rem] text-text-muted">
        {artist.trackCount} 首歌曲
        {artist.albumCount > 0 ? ` · ${artist.albumCount} 张专辑` : ""}
      </p>
    </Link>
  );
}

export function ArtistGrid({ artists }: ArtistGridProps) {
  if (artists.length === 0) {
    return (
      <div className="rounded-[8px] bg-bg-interactive/60 p-10 text-center">
        <p className="text-[1rem] font-bold text-text-base">暂无艺术家</p>
        <p className="mt-1 text-[0.875rem] text-text-muted">
          导入本地音乐后，将自动按歌曲标签整理艺术家列表。
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {artists.map((artist) => (
        <ArtistCard key={artist.name} artist={artist} />
      ))}
    </div>
  );
}

export interface AlbumGridProps {
  albums: AlbumSummary[];
  artistContext?: string;
}

function AlbumCard({ album, artistContext }: { album: AlbumSummary; artistContext?: string }) {
  const { profile } = useAlbumProfile(album.name, artistContext ?? album.artists[0]);
  const scrapedUrl = useTrackCoverUrl(
    profile ? buildAlbumCoverKey(album.name, artistContext ?? album.artists[0]) : undefined,
    profile?.coverUrl,
  );
  const fallbackUrl = useTrackCoverUrl(album.coverTrackId, album.coverUrl);
  const coverUrl = scrapedUrl ?? fallbackUrl;

  return (
    <Link
      to="/album/$name"
      params={{ name: album.name }}
      search={artistContext ? { artist: artistContext } : {}}
      className="group flex flex-col rounded-[var(--radius-surface)] bg-bg-interactive p-3.5 transition-colors hover:bg-bg-card-elevated hover:shadow-[var(--shadow-medium)]"
    >
      <div className="mb-3 flex aspect-square w-full items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={album.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <Disc3 className="h-12 w-12 text-text-muted" />
        )}
      </div>

      <p className="truncate text-[0.875rem] font-bold text-text-base">{album.name}</p>
    </Link>
  );
}

export function AlbumGrid({ albums, artistContext }: AlbumGridProps) {
  if (albums.length === 0) {
    return (
      <div className="rounded-[8px] bg-bg-interactive/60 p-10 text-center">
        <p className="text-[1rem] font-bold text-text-base">暂无专辑</p>
        <p className="mt-1 text-[0.875rem] text-text-muted">
          导入本地音乐后，将自动按歌曲标签整理专辑列表。
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {albums.map((album) => (
        <AlbumCard key={album.name} album={album} artistContext={artistContext} />
      ))}
    </div>
  );
}
