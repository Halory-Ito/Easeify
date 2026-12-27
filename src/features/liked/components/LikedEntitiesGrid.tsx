import { Link } from "@tanstack/react-router";
import { Disc3, UserRound } from "lucide-react";
import { LikeTrackButton } from "@/components/LikeTrackButton";
import { TrackSourceIcon } from "@/components/TrackSourceIcon";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useTrackCoverUrl } from "@/features/local-music/hooks/use-local-music";
import {
  buildAlbumCoverKey,
  buildArtistCoverKey,
  useAlbumProfile,
  useArtistProfile,
} from "@/features/scraper/hooks/use-metadata-scraper";
import type { LikedEntityRecord } from "@/lib/db/db";

function LikedArtistCard({
  item,
  onUnlike,
}: {
  item: LikedEntityRecord;
  onUnlike: (key: string) => void;
}) {
  const isLocal = item.source === "local";
  const { profile } = useArtistProfile(isLocal ? item.name : "");
  const scrapedUrl = useTrackCoverUrl(
    isLocal && profile ? buildArtistCoverKey(item.name) : undefined,
    profile?.avatarUrl,
  );
  const fallbackUrl = useTrackCoverUrl(isLocal ? item.coverTrackId : undefined, item.coverUrl);
  const coverUrl = scrapedUrl ?? fallbackUrl;

  const content = (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="relative aspect-square w-full max-w-[160px] overflow-hidden rounded-full bg-bg-card-mid shadow-[var(--shadow-medium)]">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <UserRound className="h-12 w-12 text-text-muted" />
          </div>
        )}
      </div>

      <div className="w-full min-w-0 space-y-0.5">
        <div className="flex items-center justify-center gap-1">
          <p className="truncate text-[0.875rem] font-bold text-text-bright">{item.name}</p>
          <TrackSourceIcon local={isLocal} />
        </div>
        <p className="text-[0.75rem] text-text-muted">{isLocal ? "本地艺术家" : "网易云艺术家"}</p>
      </div>
    </div>
  );

  return (
    <article className="group relative rounded-[var(--radius-surface)] bg-bg-interactive/45 p-4 transition-colors hover:bg-bg-interactive/80">
      <div className="absolute top-2 right-2 z-10">
        <LikeTrackButton
          liked
          trackTitle={item.name}
          onToggle={() => onUnlike(item.key)}
          className="h-7 w-7 bg-bg-surface/80 backdrop-blur-sm hover:bg-bg-surface"
        />
      </div>

      {isLocal ? (
        <Link to="/artist/$name" params={{ name: item.name }} className="block">
          {content}
        </Link>
      ) : (
        <Link to="/search" search={{ q: item.name, type: "artists" }} className="block">
          {content}
        </Link>
      )}
    </article>
  );
}

function LikedAlbumCard({
  item,
  onUnlike,
}: {
  item: LikedEntityRecord;
  onUnlike: (key: string) => void;
}) {
  const isLocal = item.source === "local";
  const { profile } = useAlbumProfile(isLocal ? item.name : "", item.artist);
  const scrapedUrl = useTrackCoverUrl(
    isLocal && profile ? buildAlbumCoverKey(item.name, item.artist) : undefined,
    profile?.coverUrl,
  );
  const fallbackUrl = useTrackCoverUrl(isLocal ? item.coverTrackId : undefined, item.coverUrl);
  const coverUrl = scrapedUrl ?? fallbackUrl;

  const content = (
    <div className="flex flex-col gap-2.5">
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Disc3 className="h-12 w-12 text-text-muted" />
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-1">
          <p className="truncate text-[0.875rem] font-bold text-text-bright">{item.name}</p>
          <TrackSourceIcon local={isLocal} />
        </div>
        <p className="truncate text-[0.75rem] text-text-muted">
          {item.artist || (isLocal ? "本地专辑" : "网易云专辑")}
        </p>
      </div>
    </div>
  );

  return (
    <article className="group relative rounded-[var(--radius-surface)] bg-bg-interactive/45 p-3 transition-colors hover:bg-bg-interactive/80">
      <div className="absolute top-5 right-5 z-10">
        <LikeTrackButton
          liked
          trackTitle={item.name}
          onToggle={() => onUnlike(item.key)}
          className="h-7 w-7 bg-bg-surface/80 backdrop-blur-sm hover:bg-bg-surface"
        />
      </div>

      {isLocal ? (
        <Link
          to="/album/$name"
          params={{ name: item.name }}
          search={item.artist ? { artist: item.artist } : {}}
          className="block"
        >
          {content}
        </Link>
      ) : (
        <Link to="/search" search={{ q: item.name, type: "albums" }} className="block">
          {content}
        </Link>
      )}
    </article>
  );
}

export interface LikedEntitiesGridProps {
  kind: "artist" | "album";
  items: LikedEntityRecord[];
  onUnlike: (key: string) => void;
}

export function LikedEntitiesGrid({ kind, items, onUnlike }: LikedEntitiesGridProps) {
  return (
    <TooltipProvider>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items.map((item) =>
          kind === "artist" ? (
            <LikedArtistCard key={item.key} item={item} onUnlike={onUnlike} />
          ) : (
            <LikedAlbumCard key={item.key} item={item} onUnlike={onUnlike} />
          ),
        )}
      </div>
    </TooltipProvider>
  );
}
