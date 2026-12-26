import { LibraryDetailSkeleton } from "@/features/library/components/LibraryDetailSkeleton";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type EditorInitialValues,
  type EditorSubmitPayload,
  FolderPlaylistEditorModal,
} from "@/features/library/components/FolderPlaylistEditorModal";
import { LibraryItemGrid } from "@/features/library/components/LibraryItemGrid";
import {
  useLibraryActions,
  useLocalPlaylists,
  usePlaylistFolderDetail,
  usePlaylistFolders,
} from "@/features/library/hooks/use-local-library";
import { FolderCover } from "@/features/library/components/FolderCover";
import type { Playlist, PlaylistFolder } from "@/lib/db/db";

interface EditorState {
  kind: "folder" | "playlist";
  mode: "edit";
  initialValues: EditorInitialValues;
}

type DeleteTarget =
  | { kind: "self"; item: PlaylistFolder }
  | { kind: "folder"; item: PlaylistFolder }
  | { kind: "playlist"; item: Playlist }
  | null;

export const Route = createFileRoute("/folder/$id")({
  component: FolderDetailPage,
});

function FolderDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const { folder, breadcrumbs, childFolders, childPlaylists, isLoading } =
    usePlaylistFolderDetail(id);
  const { folders: allFolders } = usePlaylistFolders();
  const { playlists: allPlaylists } = useLocalPlaylists();
  const {
    createFolder,
    updateFolder,
    deleteFolder,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
  } = useLibraryActions();

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  if (isLoading) {
    return <LibraryDetailSkeleton folder />;
  }

  if (!folder) {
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
          未找到该文件夹
        </p>
      </div>
    );
  }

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
    if (deleteTarget.kind === "self") {
      const parentId = deleteTarget.item.parentId;
      await deleteFolder(deleteTarget.item.id);
      setDeleteTarget(null);
      if (parentId) {
        void navigate({ to: "/folder/$id", params: { id: parentId } });
      } else {
        void navigate({ to: "/library/playlists" });
      }
      return;
    }

    if (deleteTarget.kind === "folder") {
      await deleteFolder(deleteTarget.item.id);
    } else {
      await deletePlaylist(deleteTarget.item.id);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="flex min-h-full flex-col gap-6">
      {/* Breadcrumb Navigation */}
      <nav aria-label="文件夹路径" className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
        <Link to="/library/playlists" className="font-bold text-text-muted hover:text-text-base">
          歌单
        </Link>
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <span key={crumb.id} className="inline-flex items-center gap-1.5">
              <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
              {isLast ? (
                <span className="font-bold text-text-base">{crumb.name}</span>
              ) : (
                <Link
                  to="/folder/$id"
                  params={{ id: crumb.id }}
                  className="font-bold text-text-muted hover:text-text-base"
                >
                  {crumb.name}
                </Link>
              )}
            </span>
          );
        })}
      </nav>

      {/* Folder Hero Header */}
      <div className="flex flex-wrap items-end gap-6">
        <button
          type="button"
          aria-label="编辑文件夹封面与信息"
          onClick={() =>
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
          className="group relative flex h-40 w-40 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-surface)] bg-bg-card-elevated shadow-[var(--shadow-heavy)]"
        >
          <FolderCover folder={folder} className="h-full w-full" iconClassName="h-14 w-14" />
          <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-[var(--radius-control)] bg-bg-surface/90 px-3 py-1 text-[0.75rem] font-medium text-text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            自定义封面
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-2">
          <span className="text-[0.75rem] font-bold uppercase tracking-[1.4px] text-text-muted">
            歌单文件夹
          </span>
          <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
            {folder.name}
          </h1>
          {folder.description ? (
            <p className="max-w-[640px] text-[0.875rem] text-text-secondary">
              {folder.description}
            </p>
          ) : null}
          <p className="text-[0.8125rem] text-text-muted">
            {childFolders.length} 个子文件夹 · {childPlaylists.length} 个歌单
          </p>
        </div>
      </div>

      {/* Action Bar (Icon Only) */}
      <TooltipProvider>
        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="circularPlay"
                aria-label="新建歌单"
                onClick={() => void createPlaylist({ name: "", folderId: folder.id })}
                className="h-10 w-10"
              >
                <Plus className="h-5 w-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>新建歌单</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="新建子文件夹"
                onClick={() => void createFolder({ name: "", parentId: folder.id })}
                className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
              >
                <FolderPlus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>新建子文件夹</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="icon"
                aria-label="编辑信息与封面"
                onClick={() =>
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
                aria-label="删除文件夹"
                onClick={() => setDeleteTarget({ kind: "self", item: folder })}
                className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-negative"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>删除文件夹</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>

      {/* Children Grid */}
      {childFolders.length === 0 && childPlaylists.length === 0 ? (
        <div className="empty-state flex-1">
          <p className="text-[0.9375rem] font-bold text-text-base">该文件夹还是空的</p>
          <p className="mt-1 text-[0.8125rem] text-text-muted">
            可以在此继续嵌套子文件夹，或创建属于该分类的歌单。
          </p>
        </div>
      ) : (
        <LibraryItemGrid
          folders={childFolders}
          playlists={childPlaylists}
          allFolders={allFolders}
          allPlaylists={allPlaylists}
          onEditFolder={(item) =>
            setEditor({
              kind: "folder",
              mode: "edit",
              initialValues: {
                id: item.id,
                name: item.name,
                description: item.description,
                parentFolderId: item.parentId,
                hasCover: item.hasCover,
              },
            })
          }
          onDeleteFolder={(item) => setDeleteTarget({ kind: "folder", item })}
          onEditPlaylist={(item) =>
            setEditor({
              kind: "playlist",
              mode: "edit",
              initialValues: {
                id: item.id,
                name: item.name,
                description: item.description,
                parentFolderId: item.folderId,
                hasCover: item.hasCover,
              },
            })
          }
          onDeletePlaylist={(item) => setDeleteTarget({ kind: "playlist", item })}
        />
      )}

      {editor ? (
        <FolderPlaylistEditorModal
          open
          kind={editor.kind}
          mode={editor.mode}
          initialValues={editor.initialValues}
          allFolders={allFolders}
          onSubmit={handleEditorSubmit}
          onClose={() => setEditor(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget?.kind === "playlist" ? "删除歌单" : "删除文件夹"}
        description={
          deleteTarget?.kind === "playlist"
            ? `确定要删除歌单「${deleteTarget.item.name}」吗？不会删除歌曲文件。`
            : `确定要删除文件夹「${deleteTarget?.item.name ?? ""}」吗？其嵌套子文件夹将一并移除，内部歌单会自动保留并移回上级目录。`
        }
        confirmLabel="删除"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
