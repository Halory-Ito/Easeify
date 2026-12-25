import { createFileRoute } from "@tanstack/react-router";
import { FolderPlus, Play, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlbumGrid, ArtistGrid } from "@/features/catalog/components/CatalogGrids";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import {
  type EditorInitialValues,
  type EditorSubmitPayload,
  FolderPlaylistEditorModal,
} from "@/features/library/components/FolderPlaylistEditorModal";
import { LibraryItemGrid } from "@/features/library/components/LibraryItemGrid";
import { useLibraryActions } from "@/features/library/hooks/use-local-library";
import { libraryScrollRefs, useLibraryTabStore } from "@/features/library/stores/library-tab-store";
import { LocalTrackList } from "@/features/local-music/components/LocalTrackList";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import type { Playlist, PlaylistFolder } from "@/lib/db/db";
import { cn } from "@/lib/utils";

interface EditorState {
  kind: "folder" | "playlist";
  mode: "edit";
  initialValues: EditorInitialValues;
}

type DeleteTarget =
  | { kind: "folder"; item: PlaylistFolder }
  | { kind: "playlist"; item: Playlist }
  | null;

export const Route = createFileRoute("/library")({
  component: LibraryPage,
});

function LibraryPage() {
  const { activeTab, setActiveTab } = useLibraryTabStore();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const {
    playlists,
    folders,
    localFolders,
    localTracks,
    artists,
    albums,
    isLoading: catalogLoading,
    isLibraryLoading,
    manualScanning,
    pendingPermissionFolders,
    hasAutoScanFolders,
    authorizeAndScan,
    rescanAll,
  } = useLibrarySession();
  const scrollRef = libraryScrollRefs[activeTab];
  const {
    createFolder,
    updateFolder,
    deleteFolder,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
  } = useLibraryActions();
  const { addLocalFolderFromFileList } = useLocalMusicImport();

  const [webManualScanning, setWebManualScanning] = useState(false);
  const manualScanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = manualScanInputRef.current;
    if (input) {
      input.setAttribute("webkitdirectory", "");
      input.setAttribute("directory", "");
    }
  }, []);

  const isScanningNow = manualScanning || webManualScanning;

  const handleManualScanClick = () => {
    if (hasAutoScanFolders) {
      void rescanAll();
      return;
    }
    manualScanInputRef.current?.click();
  };

  const handleManualScanChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const targetFolderId = localFolders.length === 1 ? localFolders[0]?.id : undefined;
      setWebManualScanning(true);
      try {
        await addLocalFolderFromFileList(files, targetFolderId);
      } finally {
        setWebManualScanning(false);
      }
    }
    event.target.value = "";
  };

  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const rootFolders = useMemo(() => folders.filter((folder) => !folder.parentId), [folders]);
  const rootPlaylists = useMemo(
    () => playlists.filter((playlist) => !playlist.folderId),
    [playlists],
  );

  const handlePlayTrack = (index: number) => {
    const target = localTracks[index];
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
    setQueue(localTracks, index);
  };

  const trackMenu = useTrackContextMenu(localTracks, handlePlayTrack);

  const handleEditorSubmit = async (payload: EditorSubmitPayload) => {
    if (!editor) return;
    if (editor.kind === "folder") {
      if (editor.initialValues.id) {
        await updateFolder(editor.initialValues.id, {
          name: payload.name,
          description: payload.description,
          parentId: payload.parentFolderId,
          coverBlob: payload.coverBlob,
        });
      }
      return;
    }

    if (editor.initialValues.id) {
      await updatePlaylist(editor.initialValues.id, {
        name: payload.name,
        description: payload.description,
        folderId: payload.parentFolderId,
        coverBlob: payload.coverBlob,
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === "folder") {
      await deleteFolder(deleteTarget.item.id);
    } else {
      await deletePlaylist(deleteTarget.item.id);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      {/* Header & Tabs */}
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
            我的音乐库
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("tracks")}
              className={cn(
                "cursor-pointer rounded-[var(--radius-control)] px-4 py-1.5 text-[0.875rem] font-bold transition-colors",
                activeTab === "tracks"
                  ? "bg-brand text-on-brand"
                  : "bg-bg-interactive text-text-base hover:bg-bg-card-elevated",
              )}
            >
              本地音乐 ({localTracks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("playlists")}
              className={cn(
                "cursor-pointer rounded-[var(--radius-control)] px-4 py-1.5 text-[0.875rem] font-bold transition-colors",
                activeTab === "playlists"
                  ? "bg-brand text-on-brand"
                  : "bg-bg-interactive text-text-base hover:bg-bg-card-elevated",
              )}
            >
              本地歌单 ({playlists.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("artists")}
              className={cn(
                "cursor-pointer rounded-[var(--radius-control)] px-4 py-1.5 text-[0.875rem] font-bold transition-colors",
                activeTab === "artists"
                  ? "bg-brand text-on-brand"
                  : "bg-bg-interactive text-text-base hover:bg-bg-card-elevated",
              )}
            >
              艺术家 ({artists.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("albums")}
              className={cn(
                "cursor-pointer rounded-[var(--radius-control)] px-4 py-1.5 text-[0.875rem] font-bold transition-colors",
                activeTab === "albums"
                  ? "bg-brand text-on-brand"
                  : "bg-bg-interactive text-text-base hover:bg-bg-card-elevated",
              )}
            >
              专辑 ({albums.length})
            </button>
          </div>
        </div>

        {activeTab === "tracks" ? (
          <TooltipProvider>
            <div className="flex flex-wrap items-center gap-2">
              {pendingPermissionFolders.length > 0 && !isScanningNow ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label="授权并扫描文件夹"
                      onClick={() => void authorizeAndScan()}
                      className="h-10 w-10 bg-bg-interactive text-brand hover:bg-bg-card-elevated"
                    >
                      <ShieldCheck className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>授权并扫描文件夹</TooltipContent>
                </Tooltip>
              ) : null}

              {localFolders.length > 0 ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label="重新扫描文件夹检测曲目变动"
                      disabled={isScanningNow}
                      onClick={handleManualScanClick}
                      className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                    >
                      <RefreshCw className={cn("h-4 w-4", isScanningNow && "animate-spin")} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>检查文件夹曲目变动</TooltipContent>
                </Tooltip>
              ) : null}

              {localTracks.length > 0 ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="circularPlay"
                      aria-label="播放全部"
                      onClick={() => setQueue(localTracks, 0)}
                      className="h-10 w-10"
                    >
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>播放全部</TooltipContent>
                </Tooltip>
              ) : null}

              <input
                ref={manualScanInputRef}
                type="file"
                multiple
                onChange={handleManualScanChange}
                className="sr-only"
              />
            </div>
          </TooltipProvider>
        ) : null}

        {activeTab === "playlists" ? (
          <TooltipProvider>
            <div className="flex flex-wrap items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="新建文件夹"
                    onClick={() => void createFolder({ name: "" })}
                    className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                  >
                    <FolderPlus className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>新建文件夹</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="circularPlay"
                    aria-label="新建歌单"
                    onClick={() => void createPlaylist({ name: "" })}
                    className="h-10 w-10"
                  >
                    <Plus className="h-5 w-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>新建歌单</TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        ) : null}
      </header>

      {/* Tab Views */}
      {activeTab === "tracks" ? (
        catalogLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive"
              />
            ))}
          </div>
        ) : (
          <LocalTrackList
            tracks={localTracks}
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            rowsRef={scrollRef}
            fillHeight
            onPlayTrack={handlePlayTrack}
            onRowContextMenu={trackMenu.openContextMenu}
          />
        )
      ) : (
        <div key={activeTab} ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
          {activeTab === "playlists" ? (
            isLibraryLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="h-52 animate-pulse rounded-[8px] bg-bg-interactive" />
                ))}
              </div>
            ) : rootFolders.length === 0 && rootPlaylists.length === 0 ? (
              <div className="rounded-[8px] bg-bg-interactive/60 p-10 text-center">
                <p className="text-[1rem] font-bold text-text-base">本地歌单还是空的</p>
                <p className="mt-1 text-[0.875rem] text-text-muted">
                  点击右上角「新建文件夹」或「新建歌单」，支持文件夹多层嵌套与自定义封面。
                </p>
              </div>
            ) : (
              <LibraryItemGrid
                folders={rootFolders}
                playlists={rootPlaylists}
                allFolders={folders}
                allPlaylists={playlists}
                onEditFolder={(folder) =>
                  setEditor({
                    kind: "folder",
                    mode: "edit",
                    initialValues: {
                      id: folder.id,
                      name: folder.name,
                      description: folder.description,
                      parentFolderId: folder.parentId,
                      hasCover: folder.hasCover,
                    },
                  })
                }
                onDeleteFolder={(folder) => setDeleteTarget({ kind: "folder", item: folder })}
                onEditPlaylist={(playlist) =>
                  setEditor({
                    kind: "playlist",
                    mode: "edit",
                    initialValues: {
                      id: playlist.id,
                      name: playlist.name,
                      description: playlist.description,
                      parentFolderId: playlist.folderId,
                      hasCover: playlist.hasCover,
                    },
                  })
                }
                onDeletePlaylist={(playlist) =>
                  setDeleteTarget({ kind: "playlist", item: playlist })
                }
              />
            )
          ) : activeTab === "artists" ? (
            catalogLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="h-52 animate-pulse rounded-[8px] bg-bg-interactive" />
                ))}
              </div>
            ) : (
              <ArtistGrid artists={artists} />
            )
          ) : catalogLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="h-52 animate-pulse rounded-[8px] bg-bg-interactive" />
              ))}
            </div>
          ) : (
            <AlbumGrid albums={albums} />
          )}
        </div>
      )}

      {editor ? (
        <FolderPlaylistEditorModal
          open
          kind={editor.kind}
          mode={editor.mode}
          initialValues={editor.initialValues}
          allFolders={folders}
          onSubmit={handleEditorSubmit}
          onClose={() => setEditor(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget?.kind === "folder" ? "删除文件夹" : "删除歌单"}
        description={
          deleteTarget?.kind === "folder"
            ? `确定要删除文件夹「${deleteTarget.item.name}」吗？其嵌套子文件夹将一并移除，内部歌单会自动保留并移回上级目录。`
            : `确定要删除歌单「${deleteTarget?.item.name ?? ""}」吗？歌单内的本地歌曲不会被删除。`
        }
        confirmLabel="删除"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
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
