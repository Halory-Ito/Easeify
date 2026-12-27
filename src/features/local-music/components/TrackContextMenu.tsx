import { useIsTrackLiked } from "@/features/library/hooks/use-local-library";
import { useCanScrapeTrack } from "@/features/scraper/hooks/use-metadata-scraper";
import { PickPlaylistDialog } from "@/features/library/components/PickPlaylistDialog";
import {
  getDownloadableNeteaseId,
  openDownloadDialog,
} from "@/features/netease/hooks/use-download-dialog";
import { TrackMatchDialog } from "@/features/scraper/components/TrackMatchDialog";
import {
  ArrowUpRight,
  Disc3,
  Download,
  FileText,
  FolderOpen,
  Heart,
  ListPlus,
  Pause,
  Play,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ContextMenu, type ContextMenuItem } from "@/components/ui/ContextMenu";
import type { TrackContextTarget } from "@/features/local-music/hooks/use-track-context-menu";
import type { Track } from "@/lib/db/db";

export interface TrackContextMenuProps {
  playlistId?: string;
  target: TrackContextTarget | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  extraItems?: (track: Track) => ContextMenuItem[];
  onPlay: (index: number) => void;
  onOpenLyrics: (track: Track, index: number) => void;
  onScrapeTrack: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onGoToArtist: (track: Track) => void;
  onGoToAlbum: (track: Track) => void;
  onRevealInFolder: (track: Track) => void;
  onDeleteTrack?: (track: Track) => void;
  onClose: () => void;
}

export function TrackContextMenu({
  target,
  playlistId,
  currentTrackId,
  isPlaying,
  extraItems,
  onPlay,
  onOpenLyrics,
  onScrapeTrack,
  onToggleLike,
  onGoToArtist,
  onGoToAlbum,
  onRevealInFolder,
  onDeleteTrack,
  onClose,
}: TrackContextMenuProps) {
  const [matching, setMatching] = useState<Track | null>(null);
  const [pickingPlaylist, setPickingPlaylist] = useState<Track | null>(null);
  const canScrape = useCanScrapeTrack(target?.track);
  const isTargetLiked = useIsTrackLiked(target?.track.id);
  const items = useMemo<ContextMenuItem[]>(() => {
    if (!target) return [];
    const { track, index } = target;
    const isCurrentPlaying = track.id === currentTrackId && isPlaying;
    const hasArtist = track.artists.some((item) => item.trim().length > 0);
    const hasAlbum = track.album.trim().length > 0;

    const list: ContextMenuItem[] = [
      {
        id: "play-toggle",
        label: isCurrentPlaying ? "暂停" : "播放",
        icon: isCurrentPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />,
        onSelect: () => onPlay(index),
      },
      {
        id: "open-lyrics",
        label: "查看歌词与信息",
        icon: <FileText className="h-4 w-4" />,
        onSelect: () => onOpenLyrics(track, index),
      },
      {
        id: "add-to-playlist",
        label: "添加到歌单",
        icon: <ListPlus className="h-4 w-4" />,
        onSelect: () => setPickingPlaylist(track),
      },
      ...(getDownloadableNeteaseId(track)
        ? [
            {
              id: "download-track",
              label: "下载歌曲",
              icon: <Download className="h-4 w-4" />,
              onSelect: () => openDownloadDialog(track, playlistId),
            },
          ]
        : []),
      {
        id: "toggle-like",
        label: isTargetLiked ? "取消喜欢" : "喜欢",
        icon: <Heart className={isTargetLiked ? "h-4 w-4 fill-brand text-brand" : "h-4 w-4"} />,
        onSelect: () => onToggleLike(track),
      },
    ];

    if (canScrape) {
      list.push(
        {
          id: "scrape-track",
          label: "刮削歌词与封面",
          icon: <Sparkles className="h-4 w-4" />,
          dividerBefore: true,
          onSelect: () => onScrapeTrack(track),
        },
        {
          id: "match",
          label: "歌曲资料与匹配",
          icon: <FileText className="h-4 w-4" />,
          onSelect: () => setMatching(track),
        },
      );
    }
    if (track.source === "netease") {
      list.push({
        id: "open-netease",
        label: "在网易云音乐打开",
        icon: <ArrowUpRight className="h-4 w-4" />,
        dividerBefore: true,
        onSelect: () =>
          window.open(
            `https://music.163.com/song?id=${track.sourceId}`,
            "_blank",
            "noopener,noreferrer",
          ),
      });
    }

    if (hasArtist) {
      list.push({
        id: "go-artist",
        label: "前往艺术家",
        icon: <UserRound className="h-4 w-4" />,
        dividerBefore: true,
        onSelect: () => onGoToArtist(track),
      });
    }

    if (hasAlbum) {
      list.push({
        id: "go-album",
        label: "前往专辑",
        icon: <Disc3 className="h-4 w-4" />,
        dividerBefore: !hasArtist,
        onSelect: () => onGoToAlbum(track),
      });
    }

    if (track.source === "local") {
      list.push({
        id: "reveal-in-folder",
        label: "打开文件所在目录",
        icon: <FolderOpen className="h-4 w-4" />,
        dividerBefore: !hasArtist && !hasAlbum,
        onSelect: () => onRevealInFolder(track),
      });
    }

    if (extraItems) {
      list.push(...extraItems(track));
    }

    if (onDeleteTrack && track.source === "local") {
      list.push({
        id: "delete-track",
        label: "从本地音乐库移除",
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
        dividerBefore: true,
        onSelect: () => onDeleteTrack(track),
      });
    }

    return list;
  }, [
    canScrape,
    isTargetLiked,
    target,
    playlistId,
    currentTrackId,
    isPlaying,
    extraItems,
    onPlay,
    onOpenLyrics,
    onScrapeTrack,
    onToggleLike,
    onGoToArtist,
    onGoToAlbum,
    onRevealInFolder,
    onDeleteTrack,
  ]);

  return (
    <>
      <ContextMenu
        position={target ? { x: target.x, y: target.y } : null}
        items={items}
        onClose={onClose}
      />
      {matching && <TrackMatchDialog track={matching} onClose={() => setMatching(null)} />}
      <PickPlaylistDialog track={pickingPlaylist} onClose={() => setPickingPlaylist(null)} />
    </>
  );
}
