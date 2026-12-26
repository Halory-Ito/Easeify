import { MediaCard } from "@/components/MediaCard";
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

export function ArtistCard({ artist }: { artist: ArtistSummary }) {
  const { profile } = useArtistProfile(artist.name);
  const scrapedUrl = useTrackCoverUrl(
    profile ? buildArtistCoverKey(artist.name) : undefined,
    profile?.avatarUrl,
  );
  const fallbackUrl = useTrackCoverUrl(artist.coverTrackId, artist.coverUrl);
  const coverUrl = scrapedUrl ?? fallbackUrl;

  return (
    <Link to="/artist/$name" params={{ name: artist.name }} className="group min-w-0">
      <MediaCard
        title={artist.name}
        subtitle={
          artist.trackCount +
          " 首歌曲" +
          (artist.albumCount > 0 ? " · " + artist.albumCount + " 张专辑" : "")
        }
      >
        <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-full bg-bg-card-mid shadow-[var(--shadow-medium)]">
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
      </MediaCard>
    </Link>
  );
}

export function ArtistGrid({ artists }: ArtistGridProps) {
  if (artists.length === 0) {
    return (
      <div className="empty-state min-h-full">
        <p className="text-[1rem] font-bold text-text-base">暂无艺术家</p>
        <p className="mt-1 text-[0.875rem] text-text-muted">
          导入本地音乐后，将自动按歌曲标签整理艺术家列表。
        </p>
      </div>
    );
  }

  return (
    <div className="media-grid">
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

export function AlbumCard({
  album,
  artistContext,
}: {
  album: AlbumSummary;
  artistContext?: string;
}) {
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
      className="group min-w-0"
    >
      <MediaCard title={album.name}>
        <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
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
      </MediaCard>
    </Link>
  );
}

export function AlbumGrid({ albums, artistContext }: AlbumGridProps) {
  if (albums.length === 0) {
    return (
      <div className="empty-state min-h-full">
        <p className="text-[1rem] font-bold text-text-base">暂无专辑</p>
        <p className="mt-1 text-[0.875rem] text-text-muted">
          导入本地音乐后，将自动按歌曲标签整理专辑列表。
        </p>
      </div>
    );
  }

  return (
    <div className="media-grid">
      {albums.map((album) => (
        <AlbumCard key={album.name} album={album} artistContext={artistContext} />
      ))}
    </div>
  );
}
