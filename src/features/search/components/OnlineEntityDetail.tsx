import { ArrowLeft, Disc3, Play, UserRound } from "lucide-react";
import type { RefObject } from "react";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useIsEntityLiked, useLikedEntityActions } from "@/features/liked/hooks/use-liked-entities";
import { usePlayerStore } from "@/features/player/stores/player-store";
import type { SearchTrackItem, SelectedOnlineEntity } from "../hooks/use-music-search";
import { SearchResults } from "./SearchResults";

export function OnlineEntityDetail({
  entity,
  items,
  scrollRef,
  loading,
  error,
  onBack,
  onRetry,
}: {
  entity: NonNullable<SelectedOnlineEntity>;
  items: SearchTrackItem[];
  scrollRef: RefObject<HTMLElement | null>;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onRetry: () => void;
}) {
  const setQueue = usePlayerStore((s) => s.setQueue);

  const isArtist = entity.kind === "artist";
  const title = isArtist ? entity.artist.name : entity.album.name;
  const coverUrl = isArtist ? entity.artist.avatarUrl : entity.album.coverUrl;
  const subtitle = isArtist
    ? "热门歌曲"
    : [
        entity.album.artists.join(" / "),
        entity.album.publishTime ? String(new Date(entity.album.publishTime).getFullYear()) : "",
      ]
        .filter(Boolean)
        .join(" · ");

  const queueKey = isArtist
    ? `search:online:artist:${entity.artist.id}`
    : `search:online:album:${entity.album.id}`;
  const likeInput = isArtist
    ? {
        kind: "artist" as const,
        source: "netease" as const,
        name: entity.artist.name,
        providerId: entity.artist.id,
        coverUrl: entity.artist.avatarUrl,
      }
    : {
        kind: "album" as const,
        source: "netease" as const,
        name: entity.album.name,
        artist: entity.album.artists[0],
        providerId: entity.album.id,
        coverUrl: entity.album.coverUrl,
      };
  const liked = useIsEntityLiked(likeInput);
  const { toggleLikeEntity } = useLikedEntityActions();

  return (
    <div className="space-y-5">
      <Button
        onClick={onBack}
        className="h-auto bg-transparent px-0 py-1 text-sm font-medium text-text-muted hover:bg-transparent hover:text-text-base"
      >
        <ArrowLeft className="size-4" />
        返回搜索结果
      </Button>

      <header className="flex flex-wrap items-end gap-5">
        <div
          className={
            isArtist
              ? "flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg-card-mid shadow-[var(--shadow-heavy)]"
              : "flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-heavy)]"
          }
        >
          {coverUrl ? (
            <img src={coverUrl} alt={title} className="size-full object-cover" />
          ) : isArtist ? (
            <UserRound className="size-10 text-text-muted" />
          ) : (
            <Disc3 className="size-10 text-text-muted" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs text-text-secondary">{isArtist ? "在线艺术家" : "在线专辑"}</p>
          <h2 className="truncate font-[family-name:var(--font-title)] text-2xl font-bold text-text-bright">
            {title}
          </h2>
          {subtitle ? <p className="truncate text-sm text-text-muted">{subtitle}</p> : null}
        </div>

        <TooltipProvider>
          <div className="flex shrink-0 items-center gap-1">
            {items.length > 0 ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="播放全部"
                    onClick={() =>
                      setQueue(
                        items.map((item) => item.track),
                        0,
                        queueKey,
                      )
                    }
                  >
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>播放全部</TooltipContent>
              </Tooltip>
            ) : null}

            <LikeTrackButton
              liked={liked}
              trackTitle={title}
              onToggle={() => void toggleLikeEntity(likeInput)}
              className="h-9 w-9"
            />
          </div>
        </TooltipProvider>
      </header>

      <SearchResults
        items={items}
        mode="online"
        keyword={title}
        scrollRef={scrollRef}
        loading={loading}
        error={error}
        onRetry={onRetry}
      />
    </div>
  );
}
