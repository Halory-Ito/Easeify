import { VirtualCardGrid } from "@/components/VirtualCardGrid";
import { albumDragType } from "@/features/library/utils/album-drop";
import { Disc3, UserRound } from "lucide-react";
import type { RefObject } from "react";
import { MediaCard } from "@/components/MediaCard";
import { Button } from "@/components/ui/Button";
import type { NeteaseAlbumDTO, NeteaseArtistDTO } from "@/lib/netease";

function formatAlbumSubtitle(album: NeteaseAlbumDTO): string {
  const parts: string[] = [];
  if (album.artists.length > 0) parts.push(album.artists.join(" / "));
  if (album.publishTime) {
    parts.push(String(new Date(album.publishTime).getFullYear()));
  }
  return parts.join(" · ");
}

function formatArtistSubtitle(artist: NeteaseArtistDTO): string | undefined {
  const parts: string[] = [];
  if (artist.musicCount) parts.push(`${artist.musicCount} 首歌曲`);
  if (artist.albumCount) parts.push(`${artist.albumCount} 张专辑`);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

function GridSkeleton() {
  return (
    <div className="media-grid">
      {Array.from({ length: 10 }, (_, i) => (
        <div
          key={i}
          className="aspect-square animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive/60"
        />
      ))}
    </div>
  );
}

function EmptySearchState({
  title,
  description,
  onRetry,
}: {
  title: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <p className="text-[0.9375rem] font-bold text-text-base">{title}</p>
      {description ? <p className="text-[0.8125rem] text-text-muted">{description}</p> : null}
      {onRetry ? (
        <Button variant="darkPill" onClick={onRetry} className="mt-1">
          重试
        </Button>
      ) : null}
    </div>
  );
}

export function OnlineArtistSearchGrid({
  artists,
  keyword,
  scrollRef,
  loading,
  error,
  hasMore,
  loadingMore,
  onSelect,
  onRetry,
  onLoadMore,
}: {
  artists: NeteaseArtistDTO[];
  keyword: string;
  scrollRef: RefObject<HTMLElement | null>;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  onSelect: (artist: NeteaseArtistDTO) => void;
  onRetry: () => void;
  onLoadMore: () => void;
}) {
  if (!keyword) {
    return (
      <EmptySearchState title="搜索网易云艺术家" description="输入艺术家名称查找歌手及热门曲目。" />
    );
  }
  if (loading) return <GridSkeleton />;
  if (error) return <EmptySearchState title={error} onRetry={onRetry} />;
  if (artists.length === 0) {
    return (
      <EmptySearchState title="未找到相关艺术家" description="换个关键词试试，或切换到本地查找。" />
    );
  }

  return (
    <VirtualCardGrid
      items={artists}
      scrollRef={scrollRef}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
      renderItem={(artist) => (
        <Button
          key={artist.id}
          onClick={() => onSelect(artist)}
          className="group block h-auto min-w-0 bg-transparent p-0 text-left font-normal hover:bg-transparent"
        >
          <MediaCard title={artist.name} subtitle={formatArtistSubtitle(artist)}>
            <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-full bg-bg-card-mid shadow-[var(--shadow-medium)]">
              {artist.avatarUrl ? (
                <img
                  src={artist.avatarUrl}
                  alt={artist.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <UserRound className="h-12 w-12 text-text-muted" />
              )}
            </div>
          </MediaCard>
        </Button>
      )}
    />
  );
}

export function OnlineAlbumSearchGrid({
  albums,
  keyword,
  scrollRef,
  loading,
  error,
  hasMore,
  loadingMore,
  onSelect,
  onRetry,
  onLoadMore,
}: {
  albums: NeteaseAlbumDTO[];
  keyword: string;
  scrollRef: RefObject<HTMLElement | null>;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  onSelect: (album: NeteaseAlbumDTO) => void;
  onRetry: () => void;
  onLoadMore: () => void;
}) {
  if (!keyword) {
    return (
      <EmptySearchState
        title="搜索网易云专辑"
        description="输入专辑名称或艺术家查找完整专辑曲目。"
      />
    );
  }
  if (loading) return <GridSkeleton />;
  if (error) return <EmptySearchState title={error} onRetry={onRetry} />;
  if (albums.length === 0) {
    return (
      <EmptySearchState title="未找到相关专辑" description="换个关键词试试，或切换到本地查找。" />
    );
  }

  return (
    <VirtualCardGrid
      items={albums}
      scrollRef={scrollRef}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
      renderItem={(album) => (
        <Button
          key={album.id}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(albumDragType, album.id);
            event.dataTransfer.effectAllowed = "copy";
          }}
          onClick={() => onSelect(album)}
          className="group block h-auto min-w-0 bg-transparent p-0 text-left font-normal hover:bg-transparent"
        >
          <MediaCard title={album.name} subtitle={formatAlbumSubtitle(album)}>
            <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
              {album.coverUrl ? (
                <img
                  src={album.coverUrl}
                  draggable={false}
                  alt={album.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <Disc3 className="h-12 w-12 text-text-muted" />
              )}
            </div>
          </MediaCard>
        </Button>
      )}
    />
  );
}
