import { VirtualTrackList } from "@/components/VirtualTrackList";
import { LibraryDetailSkeleton } from "@/features/library/components/LibraryDetailSkeleton";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronRight,
  Download,
  ListPlus,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AddTracksToPlaylistModal } from "@/features/library/components/AddTracksToPlaylistModal";
import {
  type EditorSubmitPayload,
  FolderPlaylistEditorModal,
} from "@/features/library/components/FolderPlaylistEditorModal";
import { PlaylistCoverPreview } from "@/features/library/components/PlaylistCover";
import { useRefreshDynamicPlaylist } from "@/features/library/hooks/use-daily-playlist-sync";
import {
  useLibraryActions,
  useLocalPlaylist,
  usePlaylistFolders,
} from "@/features/library/hooks/use-local-library";
import { BatchDownloadDialog } from "@/features/netease/components/BatchDownloadDialog";
import { filterBatchDownloadableTracks } from "@/features/netease/utils/download-track-file";
import { usePlayerStore } from "@/features/player/stores/player-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/playlist/$id")({
  component: PlaylistDetailPage,
});

function PlaylistDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { playlist, breadcrumbs, tracks, localTracks, storedIds, isLoading } = useLocalPlaylist(id);
  const { folders: allFolders } = usePlaylistFolders();
  const { updatePlaylist, deletePlaylist, addTracksToPlaylist, removeTrackFromPlaylist } =
    useLibraryActions();
  const {
    canRefresh: canRefreshDynamic,
    isRefreshing: isRefreshingDynamic,
    refresh: refreshDynamicPlaylist,
  } = useRefreshDynamicPlaylist(playlist);

  const setQueue = usePlayerStore((s) => s.setQueue);

  const [addTracksOpen, setAddTracksOpen] = useState(false);
  const [batchDownloadOpen, setBatchDownloadOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const existingTrackIds = useMemo(() => new Set(tracks.map((item) => item.id)), [tracks]);
  const { downloadable: downloadableTracks } = useMemo(
    () => filterBatchDownloadableTracks(tracks),
    [tracks],
  );
  const playlistPath = useMemo(
    () => [...breadcrumbs.map((crumb) => crumb.name), ...(playlist ? [playlist.name] : [])],
    [breadcrumbs, playlist],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const items = useMemo(
    () => tracks.map((track) => ({ track, isLocalMatch: track.source === "local" })),
    [tracks],
  );

  const handleConfirmDelete = async () => {
    if (!playlist) return;
    const parentFolderId = playlist.folderId;
    await deletePlaylist(playlist.id);
    setConfirmOpen(false);
    if (parentFolderId) {
      void navigate({ to: "/folder/$id", params: { id: parentFolderId } });
    } else {
      void navigate({ to: "/library/playlists" });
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
    return <LibraryDetailSkeleton />;
  }

  if (!playlist) {
    return (
      <div className="flex min-h-full flex-col items-start">
        <Link
          to="/library/playlists"
          className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-text-muted hover:text-text-base"
        >
          <ArrowLeft className="h-4 w-4" />
          返回音乐库
        </Link>
        <p className="empty-state w-full flex-1 text-[1rem] font-bold text-text-base">
          未找到该歌单
        </p>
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
        <Link to="/library/playlists" className="font-bold text-text-muted hover:text-text-base">
          歌单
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
        <PlaylistCoverPreview
          playlistId={playlist.id}
          hasCustomCover={playlist.hasCover}
          remoteCoverUrl={playlist.coverUrl}
          alt={playlist.name}
        />

        <div className="min-w-0 flex-1 space-y-2">
          <span className="text-[0.75rem] font-bold uppercase tracking-[1.4px] text-text-muted">
            歌单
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
        <div className="flex shrink-0 items-center gap-3 px-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="播放全部"
                disabled={tracks.length === 0}
                onClick={() => setQueue(tracks, 0, id)}
              >
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>播放全部</TooltipContent>
          </Tooltip>

          {canRefreshDynamic ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="icon"
                  aria-label="刷新歌单"
                  disabled={isRefreshingDynamic}
                  onClick={refreshDynamicPlaylist}
                >
                  <RefreshCw className={cn("h-4 w-4", isRefreshingDynamic && "animate-spin")} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>刷新歌单</TooltipContent>
            </Tooltip>
          ) : null}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="批量下载"
                disabled={downloadableTracks.length === 0}
                onClick={() => setBatchDownloadOpen(true)}
              >
                <Download className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>批量下载</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="icon" aria-label="添加歌曲" onClick={() => setAddTracksOpen(true)}>
                <ListPlus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>添加歌曲</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="icon" aria-label="编辑信息与封面" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>编辑信息与封面</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="icon" aria-label="删除歌单" onClick={() => setConfirmOpen(true)}>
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
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
          <VirtualTrackList
            key={id}
            items={items}
            queueKey={id}
            scrollRef={scrollRef}
            extraItems={(track) => [
              {
                id: "remove-from-playlist",
                label: "从当前歌单移除",
                icon: <X className="h-4 w-4" />,
                dividerBefore: true,
                onSelect: () =>
                  void removeTrackFromPlaylist(playlist.id, storedIds.get(track.id) ?? track.id),
              },
            ]}
          />
        </div>
      )}

      <AddTracksToPlaylistModal
        open={addTracksOpen}
        playlistName={playlist.name}
        availableTracks={localTracks}
        existingTrackIds={existingTrackIds}
        onAddTrack={(trackId) => addTracksToPlaylist(playlist.id, [trackId])}
        onRemoveTrack={(trackId) =>
          removeTrackFromPlaylist(playlist.id, storedIds.get(trackId) ?? trackId)
        }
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

      <BatchDownloadDialog
        open={batchDownloadOpen}
        playlist={playlist}
        tracks={tracks}
        playlistPath={playlistPath}
        onClose={() => setBatchDownloadOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="删除歌单"
        description={`确定要删除歌单「${playlist.name}」吗？不会删除歌曲文件。`}
        confirmLabel="删除"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
