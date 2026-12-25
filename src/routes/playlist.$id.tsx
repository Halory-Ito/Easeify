import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, ListPlus, Pause, Pencil, Play, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlbumLink, ArtistLinks } from "@/features/catalog/components/CatalogLinks";
import { AddTracksToPlaylistModal } from "@/features/library/components/AddTracksToPlaylistModal";
import {
  type EditorSubmitPayload,
  FolderPlaylistEditorModal,
} from "@/features/library/components/FolderPlaylistEditorModal";
import { PlaylistCover } from "@/features/library/components/PlaylistCover";
import {
  useLibraryActions,
  useLocalPlaylist,
  usePlaylistFolders,
} from "@/features/library/hooks/use-local-library";
import { QualityBadge } from "@/features/local-music/components/QualityBadge";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { useLocalTracks } from "@/features/local-music/hooks/use-local-music";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { cn, formatDuration } from "@/lib/utils";

export const Route = createFileRoute("/playlist/$id")({
  component: PlaylistDetailPage,
});

function PlaylistDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { playlist, breadcrumbs, tracks, isLoading } = useLocalPlaylist(id);
  const { folders: allFolders } = usePlaylistFolders();
  const { tracks: localTracks } = useLocalTracks();
  const { updatePlaylist, deletePlaylist, addTracksToPlaylist, removeTrackFromPlaylist } =
    useLibraryActions();

  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const [addTracksOpen, setAddTracksOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const existingTrackIds = useMemo(() => new Set(tracks.map((item) => item.id)), [tracks]);

  const handlePlayTrack = (index: number) => {
    const target = tracks[index];
    if (!target) return;
    if (currentTrack?.id === target.id && usePlayerStore.getState().playlistId === id) {
      if (isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
      togglePlay();
      return;
    }
    setQueue(tracks, index, id);
  };

  const trackMenu = useTrackContextMenu(tracks, handlePlayTrack, id);

  const handleConfirmDelete = async () => {
    if (!playlist) return;
    const parentFolderId = playlist.folderId;
    await deletePlaylist(playlist.id);
    setConfirmOpen(false);
    if (parentFolderId) {
      void navigate({ to: "/folder/$id", params: { id: parentFolderId } });
    } else {
      void navigate({ to: "/library" });
    }
  };

  const handleEditSubmit = async (payload: EditorSubmitPayload) => {
    if (!playlist) return;
    await updatePlaylist(playlist.id, {
      name: payload.name,
      description: payload.description,
      folderId: payload.parentFolderId,
      coverBlob: payload.coverBlob,
    });
  };

  if (isLoading) {
    return <p className="text-[0.875rem] text-text-muted">正在加载歌单...</p>;
  }

  if (!playlist) {
    return (
      <div className="space-y-4">
        <Link
          to="/library"
          className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-text-muted hover:text-text-base"
        >
          <ArrowLeft className="h-4 w-4" />
          返回音乐库
        </Link>
        <p className="text-[1rem] font-bold text-text-base">未找到该歌单</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      {/* Breadcrumb Navigation */}
      <nav
        aria-label="歌单路径"
        className="flex shrink-0 flex-wrap items-center gap-1.5 text-[0.8125rem]"
      >
        <Link to="/library" className="font-bold text-text-muted hover:text-text-base">
          本地歌单
        </Link>
        {breadcrumbs.map((crumb) => (
          <span key={crumb.id} className="inline-flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
            <Link
              to="/folder/$id"
              params={{ id: crumb.id }}
              className="font-bold text-text-muted hover:text-text-base"
            >
              {crumb.name}
            </Link>
          </span>
        ))}
        <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
        <span className="font-bold text-text-base">{playlist.name}</span>
      </nav>

      {/* Hero Header */}
      <div className="flex shrink-0 flex-wrap items-end gap-6">
        <button
          type="button"
          aria-label="编辑歌单封面与信息"
          onClick={() => setEditOpen(true)}
          className="group relative flex h-40 w-40 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-surface)] bg-bg-card-elevated shadow-[var(--shadow-heavy)]"
        >
          <PlaylistCover
            playlistId={playlist.id}
            hasCustomCover={playlist.hasCover}
            remoteCoverUrl={playlist.coverUrl}
            alt={playlist.name}
            className="h-full w-full rounded-none bg-bg-card-elevated"
            iconClassName="h-14 w-14"
          />
          <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-[var(--radius-control)] bg-bg-surface/90 px-3 py-1 text-[0.75rem] font-medium text-text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            自定义封面
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-2">
          <span className="text-[0.75rem] font-bold uppercase tracking-[1.4px] text-text-muted">
            {playlist.source === "netease" ? "网易云歌单" : "本地歌单"}
          </span>
          <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
            {playlist.name}
          </h1>
          {playlist.description ? (
            <p className="max-w-[640px] text-[0.875rem] text-text-secondary">
              {playlist.description}
            </p>
          ) : null}
          <p className="text-[0.8125rem] text-text-muted">共 {tracks.length} 首歌曲</p>
        </div>
      </div>

      {/* Action Bar (Icon Only) */}
      <TooltipProvider>
        <div className="flex shrink-0 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="circularPlay"
                aria-label="播放全部"
                disabled={tracks.length === 0}
                onClick={() => setQueue(tracks, 0, id)}
                className="h-10 w-10"
              >
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>播放全部</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="添加歌曲"
                onClick={() => setAddTracksOpen(true)}
                className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
              >
                <ListPlus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>添加歌曲</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="编辑信息与封面"
                onClick={() => setEditOpen(true)}
                className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>编辑信息与封面</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="删除歌单"
                onClick={() => setConfirmOpen(true)}
                className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-negative"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>删除歌单</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>

      {tracks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="text-[0.875rem] text-text-muted">歌单里还没有歌曲。</p>
          <Button
            variant="darkPill"
            onClick={() => setAddTracksOpen(true)}
            className="mt-3 px-4 py-1.5 text-[0.8125rem]"
          >
            <ListPlus className="h-4 w-4" />
            添加歌曲
          </Button>
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
          {tracks.map((track, idx) => {
            const isActive = track.id === currentTrack?.id;
            return (
              <div
                key={track.id}
                onContextMenu={(event) => trackMenu.openContextMenu(event, track, idx)}
                className={cn(
                  "group flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-4 py-2 transition-colors hover:bg-bg-interactive",
                  isActive && "bg-bg-interactive/80",
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    aria-label={
                      isActive && isPlaying ? `暂停 ${track.title}` : `播放 ${track.title}`
                    }
                    onClick={() => handlePlayTrack(idx)}
                    className="flex w-6 shrink-0 cursor-pointer items-center justify-center"
                  >
                    {isActive && isPlaying ? (
                      <Pause className="h-4 w-4 fill-brand text-brand" />
                    ) : (
                      <>
                        <span
                          className={cn(
                            "text-[0.75rem] tabular-nums group-hover:hidden",
                            isActive ? "font-bold text-brand" : "text-text-muted",
                          )}
                        >
                          {idx + 1}
                        </span>
                        <Play className="hidden h-4 w-4 fill-current text-text-base group-hover:block" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label={`播放 ${track.title}`}
                    onClick={() => handlePlayTrack(idx)}
                    className="shrink-0 cursor-pointer"
                  >
                    <TrackCover
                      trackId={track.id}
                      remoteCoverUrl={track.coverUrl}
                      alt={track.title}
                      className="h-10 w-10 rounded-[var(--radius-media)]"
                      iconClassName="h-4 w-4"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePlayTrack(idx)}
                        className={cn(
                          "cursor-pointer truncate text-left text-[0.875rem] font-bold transition-colors",
                          isActive ? "text-brand" : "text-text-base",
                        )}
                      >
                        {track.title}
                      </button>
                      <QualityBadge quality={track.audioQuality} />
                    </div>
                    <div className="flex min-w-0 items-center gap-1.5 text-[0.75rem] text-text-muted">
                      <ArtistLinks artists={track.artists} />
                      <span className="shrink-0">·</span>
                      <AlbumLink album={track.album} artist={track.artists[0]} />
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`从歌单移除 ${track.title}`}
                          onClick={() => void removeTrackFromPlaylist(playlist.id, track.id)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-bg-card-elevated hover:text-negative"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>从歌单移除</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                  <span className="w-10 text-right text-[0.75rem] tabular-nums text-text-muted">
                    {formatDuration(track.durationSec)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AddTracksToPlaylistModal
        open={addTracksOpen}
        playlistName={playlist.name}
        availableTracks={localTracks}
        existingTrackIds={existingTrackIds}
        onAddTrack={(trackId) => addTracksToPlaylist(playlist.id, [trackId])}
        onRemoveTrack={(trackId) => removeTrackFromPlaylist(playlist.id, trackId)}
        onAddAllFiltered={(trackIds) => addTracksToPlaylist(playlist.id, trackIds)}
        onClose={() => setAddTracksOpen(false)}
      />

      <FolderPlaylistEditorModal
        open={editOpen}
        kind="playlist"
        mode="edit"
        initialValues={{
          id: playlist.id,
          name: playlist.name,
          description: playlist.description,
          parentFolderId: playlist.folderId,
          hasCover: playlist.hasCover,
        }}
        allFolders={allFolders}
        onSubmit={handleEditSubmit}
        onClose={() => setEditOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="删除歌单"
        description={`确定要删除歌单「${playlist.name}」吗？歌单内的本地歌曲不会被删除。`}
        confirmLabel="删除"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />

      <TrackContextMenu
        target={trackMenu.target}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        extraItems={(track) => [
          {
            id: "remove-from-playlist",
            label: "从当前歌单移除",
            icon: <X className="h-4 w-4" />,
            dividerBefore: true,
            onSelect: () => void removeTrackFromPlaylist(playlist.id, track.id),
          },
        ]}
        onClose={trackMenu.closeContextMenu}
        {...trackMenu.actions}
      />
    </div>
  );
}
