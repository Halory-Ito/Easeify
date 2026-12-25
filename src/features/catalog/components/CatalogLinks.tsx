import { Link } from "@tanstack/react-router";
import { Fragment } from "react";
import { cn } from "@/lib/utils";

export interface ArtistLinksProps {
  artists: string[];
  className?: string;
  linkClassName?: string;
  separator?: string;
}

export function ArtistLinks({
  artists,
  className,
  linkClassName,
  separator = " / ",
}: ArtistLinksProps) {
  const items = artists.map((name) => name.trim()).filter(Boolean);
  const displayItems = items.length > 0 ? items : ["未知艺术家"];

  return (
    <span className={cn("inline-block max-w-full truncate align-bottom", className)}>
      {displayItems.map((artist, index) => (
        <Fragment key={`${artist}-${index}`}>
          {index > 0 ? <span className="text-text-muted">{separator}</span> : null}
          <Link
            to="/artist/$name"
            params={{ name: artist }}
            onClick={(event) => event.stopPropagation()}
            className={cn("transition-colors hover:text-text-base", linkClassName)}
          >
            {artist}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}

export interface AlbumLinkProps {
  album: string;
  artist?: string;
  className?: string;
}

export function AlbumLink({ album, artist, className }: AlbumLinkProps) {
  const name = album.trim() || "未知专辑";

  return (
    <Link
      to="/album/$name"
      params={{ name }}
      search={artist?.trim() ? { artist: artist.trim() } : {}}
      onClick={(event) => event.stopPropagation()}
      className={cn("truncate transition-colors hover:text-text-base", className)}
    >
      {name}
    </Link>
  );
}
