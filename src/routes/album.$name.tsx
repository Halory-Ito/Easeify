import { AlbumContents } from "@/features/scraper/components/AlbumContents";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Disc3, Loader2, Play, Shuffle, Sparkles } from "lucide-react";
import { ExpandableDescription } from "@/features/catalog/components/ExpandableDescription";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ArtistLinks } from "@/features/catalog/components/CatalogLinks";
import { useAlbumDetail } from "@/features/catalog/hooks/use-catalog";
import { useIsEntityLiked, useLikedEntityActions } from "@/features/liked/hooks/use-liked-entities";
import { formatTotalDuration } from "@/features/catalog/utils/catalog-utils";
import { LocalTrackList } from "@/features/local-music/components/LocalTrackList";
import { QualityBadge } from "@/features/local-music/components/QualityBadge";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import {
  buildAlbumCoverKey,
  useAlbumProfile,
  useScrapeAlbumMutation,
} from "@/features/scraper/hooks/use-metadata-scraper";

interface AlbumRouteSearch {
  artist?: string;
}

export const Route = createFileRoute("/album/$name")({
  validateSearch: (search: Record<string, unknown>): AlbumRouteSearch => ({
    artist: typeof search.artist === "string" && search.artist.trim() ? search.artist : undefined,
  }),
  component: AlbumDetailPage,
});

function AlbumDetailPage() {
  const { name } = Route.useParams();
  const { artist } = Route.useSearch();
  const decodedName = (() => {
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  })();

  const { detail, isLoading } = useAlbumDetail(decodedName, artist);
  const profileArtist = artist ?? detail?.artists[0];
  const { profile } = useAlbumProfile(decodedName, profileArtist);
  const scrapeAlbum = useScrapeAlbumMutation();

  const scrapedCoverUrl = useTrackCoverUrl(
    profile ? buildAlbumCoverKey(decodedName, profileArtist) : undefined,
    profile?.coverUrl,
  );
  const trackCoverUrl = useTrackCoverUrl(detail?.coverTrackId, detail?.coverUrl);
  const coverUrl = scrapedCoverUrl ?? trackCoverUrl;
  const albumLikeInput = detail
    ? {
        kind: "album" as const,
        source: "local" as const,
        name: detail.name,
        artist: profileArtist,
        coverUrl: profile?.coverUrl ?? detail.coverUrl,
        coverTrackId: detail.coverTrackId,
      }
    : null;
  const isAlbumLiked = useIsEntityLiked(albumLikeInput);
  const { toggleLikeEntity } = useLikedEntityActions();

  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const handlePlayTrack = (index: number) => {
    if (!detail) return;
    const target = detail.tracks[index];
    if (!target) return;
    if (currentTrack?.id === target.id) {
      if (isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
      togglePlay();
      return;
    }
    setQueue(detail.tracks, index);
  };

  const trackMenu = useTrackContextMenu(detail?.tracks ?? [], handlePlayTrack);

  const handleShufflePlay = () => {
    if (!detail || detail.tracks.length === 0) return;
    const shuffled = [...detail.tracks];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setQueue(shuffled, 0);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-end gap-6">
          <div className="h-40 w-40 animate-pulse rounded-[8px] bg-bg-interactive" />
          <div className="space-y-2">
            <div className="h-4 w-20 animate-pulse rounded bg-bg-interactive" />
            <div className="h-8 w-52 animate-pulse rounded bg-bg-interactive" />
          </div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex min-h-full flex-col items-start">
        <Link
          to="/library/albums"
          className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-text-muted hover:text-text-base"
        >
          <ArrowLeft className="h-4 w-4" />
          返回音乐库
        </Link>
        <p className="empty-state w-full flex-1 text-[1rem] font-bold text-text-base">
          未在本地音乐库中找到专辑「{decodedName}」
        </p>
      </div>
    );
  }

  const featuredQuality =
    detail.tracks.find((track) => track.audioQuality?.tier === "hi-res")?.audioQuality ??
    detail.tracks.find((track) => track.audioQuality?.lossless)?.audioQuality ??
    detail.tracks[0]?.audioQuality;

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <nav aria-label="返回导航" className="shrink-0">
        <Link
          to="/library/albums"
          className="inline-flex items-center gap-1.5 text-[0.8125rem] font-bold text-text-muted transition-colors hover:text-text-base"
        >
          <ArrowLeft className="h-4 w-4" />
          我的音乐库
        </Link>
      </nav>

      {/* Hero Header */}
      <div className="flex shrink-0 flex-wrap items-end gap-6">
        <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-surface)] bg-bg-card-elevated shadow-[var(--shadow-heavy)]">
          {coverUrl ? (
            <img src={coverUrl} alt={detail.name} className="h-full w-full object-cover" />
          ) : (
            <Disc3 className="h-16 w-16 text-text-muted" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[0.75rem] font-bold uppercase tracking-[1.4px] text-text-muted">
              专辑
            </span>
            <QualityBadge quality={featuredQuality} />
          </div>
          <h1 className="truncate font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
            {detail.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-text-muted">
            <ArtistLinks
              artists={detail.artists}
              className="font-bold text-text-secondary"
              linkClassName="hover:text-text-bright"
            />
            {profile?.publishTime ? (
              <>
                <span>·</span>
                <span>{new Date(profile.publishTime).getFullYear()}</span>
              </>
            ) : null}
            {profile?.company ? (
              <>
                <span>·</span>
                <span>{profile.company}</span>
              </>
            ) : null}
            <span>·</span>
            <span>{detail.tracks.length} 首歌曲</span>
            <span>·</span>
            <span>{formatTotalDuration(detail.totalDurationSec)}</span>
          </div>
          {profile?.description ? (
            <div className="max-w-[680px] pt-1">
              <ExpandableDescription
                key={profile.key}
                text={profile.description}
                className="text-[0.75rem] text-text-muted"
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Action Bar (Icon Only) */}
      <TooltipProvider>
        <div className="flex shrink-0 items-center gap-3 px-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="播放全部"
                onClick={() => setQueue(detail.tracks, 0)}
              >
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>播放全部</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="icon" aria-label="随机播放" onClick={handleShufflePlay}>
                <Shuffle className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>随机播放</TooltipContent>
          </Tooltip>

          {albumLikeInput ? (
            <LikeTrackButton
              liked={isAlbumLiked}
              trackTitle={detail.name}
              onToggle={() => void toggleLikeEntity(albumLikeInput)}
              className="h-9 w-9"
            />
          ) : null}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="刮削专辑资料"
                disabled={scrapeAlbum.isPending}
                onClick={() =>
                  scrapeAlbum.mutate({
                    albumName: detail.name,
                    artist: profileArtist,
                  })
                }
              >
                {scrapeAlbum.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{profile ? "重新刮削专辑资料" : "刮削专辑资料"}</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>

      {profile?.songs?.length ? (
        <AlbumContents songs={profile.songs} tracks={detail.tracks} total={profile.trackCount} />
      ) : null}
      <LocalTrackList
        tracks={detail.tracks}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        hideAlbumColumn
        fillHeight
        onPlayTrack={handlePlayTrack}
        onRowContextMenu={trackMenu.openContextMenu}
      />

      <TrackContextMenu
        target={trackMenu.target}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        onClose={trackMenu.closeContextMenu}
        {...trackMenu.actions}
      />
    </div>
  );
}
