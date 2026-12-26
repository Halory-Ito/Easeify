import { LibraryHeader } from "./LibraryHeader";
import { ImportPlaylistDialog } from "./ImportPlaylistDialog";
import { libraryScrollRefs } from "../stores/library-tab-store";
import { FolderPlus, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import {
  type EditorInitialValues,
  type EditorSubmitPayload,
  FolderPlaylistEditorModal,
} from "@/features/library/components/FolderPlaylistEditorModal";
import { LibraryItemGrid } from "@/features/library/components/LibraryItemGrid";
import { useLibraryActions } from "@/features/library/hooks/use-local-library";
import type { Playlist, PlaylistFolder } from "@/lib/db/db";
interface EditorState {
  kind: "folder" | "playlist";
  mode: "edit";
  initialValues: EditorInitialValues;
}

type DeleteTarget =
  | { kind: "folder"; item: PlaylistFolder }
  | { kind: "playlist"; item: Playlist }
  | null;
export function LibraryPlaylists() {
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const { playlists, folders, isLibraryLoading } = useLibrarySession();
  const {
    createFolder,
    updateFolder,
    deleteFolder,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
  } = useLibraryActions();
  const rootFolders = useMemo(() => folders.filter((folder) => !folder.parentId), [folders]);
  const rootPlaylists = useMemo(
    () => playlists.filter((playlist) => !playlist.folderId),
    [playlists],
  );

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
    <>
      <LibraryHeader>
        <TooltipProvider>
          <div className="flex flex-wrap items-center gap-2">
            <ImportPlaylistDialog />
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
      </LibraryHeader>
      <div ref={libraryScrollRefs.playlists} className="min-h-0 flex-1 overflow-y-auto pr-1">
        {isLibraryLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-52 animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive"
              />
            ))}
          </div>
        ) : rootFolders.length === 0 && rootPlaylists.length === 0 ? (
          <div className="empty-state min-h-full">
            <p className="text-[1rem] font-bold text-text-base">暂无歌单</p>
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
            onDeletePlaylist={(playlist) => setDeleteTarget({ kind: "playlist", item: playlist })}
          />
        )}
      </div>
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
            : `确定要删除歌单「${deleteTarget?.item.name ?? ""}」吗？不会删除歌曲文件。`
        }
        confirmLabel="删除"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
