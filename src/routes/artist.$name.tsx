import { buildArtistBackgroundKey } from "@/features/scraper/utils/auto-scrape-runner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2, Play, Shuffle, Sparkles, UserRound } from "lucide-react";
import { ExpandableDescription } from "@/features/catalog/components/ExpandableDescription";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlbumGrid } from "@/features/catalog/components/CatalogGrids";
import { useArtistDetail } from "@/features/catalog/hooks/use-catalog";
import { useIsEntityLiked, useLikedEntityActions } from "@/features/liked/hooks/use-liked-entities";
import { formatTotalDuration } from "@/features/catalog/utils/catalog-utils";
import { LocalTrackList } from "@/features/local-music/components/LocalTrackList";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import {
  buildArtistCoverKey,
  useArtistProfile,
  useScrapeArtistMutation,
} from "@/features/scraper/hooks/use-metadata-scraper";

export const Route = createFileRoute("/artist/$name")({
  component: ArtistDetailPage,
});

function ArtistDetailPage() {
  const { name } = Route.useParams();
  const decodedName = (() => {
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  })();

  const { detail, isLoading } = useArtistDetail(decodedName);
  const { profile } = useArtistProfile(decodedName);
  const scrapeArtist = useScrapeArtistMutation();

  const scrapedAvatarUrl = useTrackCoverUrl(
    profile ? buildArtistCoverKey(decodedName) : undefined,
    profile?.avatarUrl,
  );
  const background = useTrackCoverUrl(
    profile?.coverUrl ? buildArtistBackgroundKey(decodedName) : undefined,
    profile?.coverUrl,
  );
  const fallbackAvatarUrl = useTrackCoverUrl(detail?.coverTrackId, detail?.coverUrl);
  const avatarUrl = scrapedAvatarUrl ?? fallbackAvatarUrl;
  const artistLikeInput = detail
    ? {
        kind: "artist" as const,
        source: "local" as const,
        name: detail.name,
        coverUrl: profile?.avatarUrl ?? detail.coverUrl,
        coverTrackId: detail.coverTrackId,
      }
    : null;
  const isArtistLiked = useIsEntityLiked(artistLikeInput);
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
          <div className="h-40 w-40 animate-pulse rounded-full bg-bg-interactive" />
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
          to="/library/artists"
          className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-text-muted hover:text-text-base"
        >
          <ArrowLeft className="h-4 w-4" />
          返回音乐库
        </Link>
        <p className="empty-state w-full flex-1 text-[1rem] font-bold text-text-base">
          未在本地音乐库中找到艺术家「{decodedName}」
        </p>
      </div>
    );
  }

  return (
    <>
      {background && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <img
            key={background}
            src={background}
            alt=""
            className="absolute top-1/2 left-1/2 h-screen w-auto max-w-none min-w-full -translate-1/2 object-cover"
          />
          <div className="absolute inset-x-0 top-0 h-40 [mask-image:linear-gradient(to_bottom,currentColor_30%,transparent)] backdrop-blur-xl" />
          <div className="absolute inset-0 bg-linear-to-b from-bg-surface/70 via-bg-surface/85 to-bg-surface/95" />
        </div>
      )}
      <div className="space-y-6">
        <nav aria-label="返回导航">
          <Link
            to="/library/artists"
            className="inline-flex items-center gap-1.5 text-[0.8125rem] font-bold text-text-muted transition-colors hover:text-text-base"
          >
            <ArrowLeft className="h-4 w-4" />
            我的音乐库
          </Link>
        </nav>

        {/* Hero Header */}
        <div className="@container flex items-center gap-5 py-5">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg-card-elevated shadow-[var(--shadow-medium)] @sm:size-32">
            {avatarUrl ? (
              <img src={avatarUrl} alt={detail.name} className="h-full w-full object-cover" />
            ) : (
              <UserRound className="h-16 w-16 text-text-muted" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <span className="text-[0.75rem] font-bold uppercase tracking-[1.4px] text-text-muted">
              艺术家
            </span>
            <h1 className="truncate font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
              {detail.name}
            </h1>
            {profile && profile.aliases.length > 0 ? (
              <p className="truncate text-[0.75rem] text-text-muted">
                {profile.aliases.join(" / ")}
              </p>
            ) : null}
            <p className="text-[0.8125rem] text-text-muted">
              {detail.tracks.length} 首歌曲 · {detail.albums.length} 张专辑 ·{" "}
              {formatTotalDuration(detail.totalDurationSec)}
            </p>
          </div>
        </div>

        {/* Scraped Artist Bio */}
        {profile?.briefDesc ? (
          <div className="w-full space-y-1.5 rounded-[var(--radius-surface)] bg-bg-interactive/50 px-5 py-3">
            <ExpandableDescription
              key={profile.name}
              text={profile.briefDesc}
              className="text-[0.8125rem] text-text-secondary"
            />
          </div>
        ) : null}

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

            {artistLikeInput ? (
              <LikeTrackButton
                liked={isArtistLiked}
                trackTitle={detail.name}
                onToggle={() => void toggleLikeEntity(artistLikeInput)}
                className="h-9 w-9"
              />
            ) : null}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="刮削艺术家资料"
                  disabled={scrapeArtist.isPending}
                  onClick={() => scrapeArtist.mutate(detail.name)}
                >
                  {scrapeArtist.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{profile ? "重新刮削艺术家资料" : "刮削艺术家资料"}</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>

        {/* Albums Grid */}
        {detail.albums.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-[1.125rem] font-semibold text-text-bright">专辑</h2>
            <AlbumGrid albums={detail.albums} artistContext={detail.name} />
          </section>
        ) : null}

        {/* All Tracks */}
        <section className="space-y-3">
          <h2 className="text-[1.125rem] font-semibold text-text-bright">全部曲目</h2>
          <LocalTrackList
            tracks={detail.tracks}
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            onPlayTrack={handlePlayTrack}
            onRowContextMenu={trackMenu.openContextMenu}
          />
        </section>

        <TrackContextMenu
          target={trackMenu.target}
          currentTrackId={currentTrack?.id ?? null}
          isPlaying={isPlaying}
          onClose={trackMenu.closeContextMenu}
          {...trackMenu.actions}
        />
      </div>
    </>
  );
}
