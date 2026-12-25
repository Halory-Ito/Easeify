import { Link } from "@tanstack/react-router";
import { Check, FolderCog, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { QualityBadge } from "@/features/local-music/components/QualityBadge";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import type { Track } from "@/lib/db/db";
import { cn, formatDuration } from "@/lib/utils";

export interface AddTracksToPlaylistModalProps {
  open: boolean;
  playlistName: string;
  availableTracks: Track[];
  existingTrackIds: Set<string>;
  onAddTrack: (trackId: string) => Promise<void>;
  onRemoveTrack: (trackId: string) => Promise<void>;
  onAddAllFiltered: (trackIds: string[]) => Promise<void>;
  onClose: () => void;
}

export function AddTracksToPlaylistModal({
  open,
  playlistName,
  availableTracks,
  existingTrackIds,
  onAddTrack,
  onRemoveTrack,
  onAddAllFiltered,
  onClose,
}: AddTracksToPlaylistModalProps) {
  const [keyword, setKeyword] = useState("");

  const filteredTracks = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return availableTracks;
    return availableTracks.filter(
      (track) =>
        track.title.toLowerCase().includes(q) ||
        track.artists.some((artist) => artist.toLowerCase().includes(q)) ||
        track.album.toLowerCase().includes(q),
    );
  }, [availableTracks, keyword]);

  const unaddedFilteredIds = useMemo(
    () =>
      filteredTracks.filter((track) => !existingTrackIds.has(track.id)).map((track) => track.id),
    [filteredTracks, existingTrackIds],
  );

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
      <DialogContent aria-describedby={undefined} className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>添加歌曲到「{playlistName}」</DialogTitle>
        </DialogHeader>

        {availableTracks.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center">
            <p className="text-[0.875rem] font-bold text-text-base">本地曲库暂无歌曲</p>
            <p className="mt-1 text-[0.8125rem] text-text-muted">
              请先前往设置页添加本地音乐文件夹。
            </p>
            <Link to="/settings" onClick={onClose} className="mt-4">
              <Button variant="brandPill">
                <FolderCog className="h-4 w-4" />
                前往设置
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Search & Add All */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索歌名、艺术家或专辑..."
                  className="rounded-[var(--radius-control)] bg-bg-interactive pl-9 shadow-none"
                />
              </div>
              {unaddedFilteredIds.length > 0 ? (
                <Button
                  variant="darkPill"
                  onClick={() => void onAddAllFiltered(unaddedFilteredIds)}
                  className="shrink-0 px-3.5 py-2 text-[0.75rem]"
                >
                  全部添加 ({unaddedFilteredIds.length})
                </Button>
              ) : null}
            </div>

            {/* Track List */}
            <div className="max-h-[340px] space-y-0.5 overflow-y-auto pr-1">
              {filteredTracks.length === 0 ? (
                <p className="py-8 text-center text-[0.8125rem] text-text-muted">
                  未找到匹配的歌曲
                </p>
              ) : (
                filteredTracks.map((track) => {
                  const added = existingTrackIds.has(track.id);
                  return (
                    <div
                      key={track.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2 transition-colors hover:bg-bg-interactive"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <TrackCover
                          trackId={track.id}
                          remoteCoverUrl={track.coverUrl}
                          alt={track.title}
                          className="h-10 w-10 rounded-[var(--radius-media)]"
                          iconClassName="h-4 w-4"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-[0.875rem] font-bold text-text-base">
                              {track.title}
                            </p>
                            <QualityBadge quality={track.audioQuality} />
                          </div>
                          <p className="truncate text-[0.75rem] text-text-muted">
                            {track.artists.join(" / ")} · {track.album}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-[0.75rem] tabular-nums text-text-muted">
                          {formatDuration(track.durationSec)}
                        </span>
                        <button
                          type="button"
                          aria-label={added ? `从歌单移除 ${track.title}` : `添加 ${track.title}`}
                          onClick={() =>
                            void (added ? onRemoveTrack(track.id) : onAddTrack(track.id))
                          }
                          className={cn(
                            "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors",
                            added
                              ? "bg-brand/15 text-brand hover:bg-bg-card-mid hover:text-negative"
                              : "bg-bg-surface text-text-secondary hover:bg-brand hover:text-on-brand",
                          )}
                        >
                          {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
