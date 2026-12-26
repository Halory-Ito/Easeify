import { useLiveQuery } from "dexie-react-hooks";
import { Check, Plus } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PlaylistCover } from "@/features/library/components/PlaylistCover";
import { useLibraryActions, useLocalPlaylists } from "@/features/library/hooks/use-local-library";
import { getEaseifyDb, type Track } from "@/lib/db/db";
import { cn } from "@/lib/utils";

export interface PickPlaylistDialogProps {
  track: Track | null;
  onClose: () => void;
}

export function PickPlaylistDialog({ track, onClose }: PickPlaylistDialogProps) {
  const { playlists } = useLocalPlaylists();
  const { createPlaylist, addTrackToPlaylist, removeTrackFromPlaylist } = useLibraryActions();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const memberLinks = useLiveQuery(async () => {
    if (!track) return [];
    const db = getEaseifyDb();
    if (!db) return [];
    return db.playlistTracks.where("trackId").equals(track.id).toArray();
  }, [track?.id]);

  const memberPlaylistIds = useMemo(
    () => new Set((memberLinks ?? []).map((item) => item.playlistId)),
    [memberLinks],
  );

  const handleTogglePlaylist = async (playlistId: string, playlistName: string) => {
    if (!track) return;
    if (memberPlaylistIds.has(playlistId)) {
      await removeTrackFromPlaylist(playlistId, track.id);
      toast.success(`已从「${playlistName}」移除`);
    } else {
      await addTrackToPlaylist(playlistId, track);
      toast.success(`已添加到「${playlistName}」`);
    }
  };

  const handleCreateAndAdd = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!track || !trimmed || creating) return;
    setCreating(true);
    try {
      const playlist = await createPlaylist(trimmed);
      if (playlist) {
        await addTrackToPlaylist(playlist.id, track);
        toast.success(`已创建「${playlist.name}」并添加歌曲`);
        setNewName("");
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={Boolean(track)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent aria-describedby={undefined} className="max-w-[440px]">
        <DialogHeader>
          <DialogTitle>添加到歌单</DialogTitle>
        </DialogHeader>

        {track ? (
          <div className="space-y-4">
            <p className="truncate text-[0.8125rem] text-text-muted">
              {track.title}
              {track.artists.length > 0 ? ` · ${track.artists.join(" / ")}` : ""}
            </p>

            <form onSubmit={(event) => void handleCreateAndAdd(event)} className="flex gap-2">
              <Input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="新建歌单名称..."
                className="flex-1 rounded-[var(--radius-control)] bg-bg-interactive px-3.5 text-[0.8125rem] shadow-none"
              />
              <Button
                type="submit"
                variant="brandPill"
                disabled={!newName.trim() || creating}
                className="shrink-0 px-4 py-1.5 text-[0.75rem]"
              >
                <Plus className="h-3.5 w-3.5" />
                新建并添加
              </Button>
            </form>

            {playlists.length === 0 ? (
              <p className="py-6 text-center text-[0.8125rem] text-text-muted">
                暂无歌单，请在上方输入名称快速创建。
              </p>
            ) : (
              <div className="max-h-[280px] space-y-1 overflow-y-auto pr-1">
                {playlists.map((playlist) => {
                  const added = memberPlaylistIds.has(playlist.id);
                  return (
                    <Button
                      key={playlist.id}
                      onClick={() => void handleTogglePlaylist(playlist.id, playlist.name)}
                      className={cn(
                        "flex h-auto w-full items-center justify-between gap-3 bg-transparent px-2.5 py-2 text-left font-normal text-text-base hover:bg-bg-interactive",
                        added && "bg-bg-selected",
                      )}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2.5">
                        <PlaylistCover
                          playlistId={playlist.id}
                          hasCustomCover={playlist.hasCover}
                          remoteCoverUrl={playlist.coverUrl}
                          alt={playlist.name}
                          className="h-9 w-9 shrink-0 rounded-[var(--radius-media)] bg-bg-card-elevated"
                          iconClassName="h-4 w-4"
                        />
                        <span className="truncate text-[0.875rem] font-medium">
                          {playlist.name}
                        </span>
                      </span>
                      {added ? (
                        <Check className="h-4 w-4 shrink-0 text-brand" />
                      ) : (
                        <Plus className="h-4 w-4 shrink-0 text-text-muted" />
                      )}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
