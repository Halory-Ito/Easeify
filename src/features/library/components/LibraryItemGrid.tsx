import { openRename } from "@/features/library/hooks/use-rename-item";
import { useState, type MouseEvent } from "react";
import { ContextMenu } from "@/components/ui/ContextMenu";
import { Link } from "@tanstack/react-router";
import { Folder, Pencil, Trash2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PlaylistCover } from "@/features/library/components/PlaylistCover";
import { FolderCover } from "@/features/library/components/FolderCover";
import type { Playlist, PlaylistFolder } from "@/lib/db/db";

export interface LibraryItemGridProps {
  folders: PlaylistFolder[];
  playlists: Playlist[];
  allFolders: PlaylistFolder[];
  allPlaylists: Playlist[];
  onEditFolder: (folder: PlaylistFolder) => void;
  onDeleteFolder: (folder: PlaylistFolder) => void;
  onEditPlaylist: (playlist: Playlist) => void;
  onDeletePlaylist: (playlist: Playlist) => void;
}

export function LibraryItemGrid({
  folders,
  playlists,
  allFolders,
  allPlaylists,
  onEditFolder,
  onDeleteFolder,
  onEditPlaylist,
  onDeletePlaylist,
}: LibraryItemGridProps) {
  const [menu, setMenu] = useState<{ x: number; y: number; rename: () => void } | null>(null);
  function showMenu(event: MouseEvent, rename: () => void) {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY, rename });
  }
  return (
    <TooltipProvider>
      <ContextMenu
        position={menu}
        items={
          menu
            ? [
                {
                  id: "rename",
                  label: "重命名",
                  icon: <Pencil className="h-4 w-4" />,
                  onSelect: menu.rename,
                },
              ]
            : []
        }
        onClose={() => setMenu(null)}
      />
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {/* Folder Cards */}
        {folders.map((folder) => {
          const subFolderCount = allFolders.filter((item) => item.parentId === folder.id).length;
          const subPlaylistCount = allPlaylists.filter(
            (item) => item.folderId === folder.id,
          ).length;
          const summaryParts: string[] = [];
          if (subFolderCount > 0) summaryParts.push(`${subFolderCount} 个子文件夹`);
          if (subPlaylistCount > 0) summaryParts.push(`${subPlaylistCount} 个歌单`);
          const subtitle =
            folder.description || (summaryParts.length > 0 ? summaryParts.join(" · ") : "空文件夹");

          return (
            <div
              key={folder.id}
              onContextMenu={(event) => showMenu(event, () => openRename("folder", folder))}
              className="group relative flex flex-col rounded-[var(--radius-surface)] bg-bg-interactive p-3.5 transition-colors hover:bg-bg-card-elevated hover:shadow-[var(--shadow-medium)]"
            >
              <div className="absolute top-3 right-3 z-10 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`编辑文件夹 ${folder.name}`}
                      onClick={() => onEditFolder(folder)}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-bg-base/80 text-text-muted transition-colors hover:bg-bg-base hover:text-text-base"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>编辑文件夹</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`删除文件夹 ${folder.name}`}
                      onClick={() => onDeleteFolder(folder)}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-bg-base/80 text-text-muted transition-colors hover:bg-bg-base hover:text-negative"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>删除文件夹</TooltipContent>
                </Tooltip>
              </div>

              <Link to="/folder/$id" params={{ id: folder.id }} className="flex flex-1 flex-col">
                <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
                  <FolderCover
                    folder={folder}
                    className="h-full w-full"
                    iconClassName="h-10 w-10"
                  />
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-[4px] bg-bg-base/80 px-1.5 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-text-secondary">
                    <Folder className="h-3 w-3" />
                    文件夹
                  </span>
                </div>
                <h2 className="truncate text-[0.875rem] font-bold text-text-base">{folder.name}</h2>
                <p className="mt-0.5 truncate text-[0.75rem] text-text-muted">{subtitle}</p>
              </Link>
            </div>
          );
        })}

        {/* Playlist Cards */}
        {playlists.map((playlist) => (
          <div
            key={playlist.id}
            onContextMenu={(event) => showMenu(event, () => openRename("playlist", playlist))}
            className="group relative flex flex-col rounded-[var(--radius-surface)] bg-bg-interactive p-3.5 transition-colors hover:bg-bg-card-elevated hover:shadow-[var(--shadow-medium)]"
          >
            <div className="absolute top-3 right-3 z-10 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`编辑歌单 ${playlist.name}`}
                    onClick={() => onEditPlaylist(playlist)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-bg-base/80 text-text-muted transition-colors hover:bg-bg-base hover:text-text-base"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>编辑歌单</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`删除歌单 ${playlist.name}`}
                    onClick={() => onDeletePlaylist(playlist)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-bg-base/80 text-text-muted transition-colors hover:bg-bg-base hover:text-negative"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>删除歌单</TooltipContent>
              </Tooltip>
            </div>

            <Link to="/playlist/$id" params={{ id: playlist.id }} className="flex flex-1 flex-col">
              <div className="mb-3 aspect-square w-full overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]">
                <PlaylistCover
                  playlistId={playlist.id}
                  hasCustomCover={playlist.hasCover}
                  remoteCoverUrl={playlist.coverUrl}
                  alt={playlist.name}
                  className="h-full w-full rounded-none"
                  iconClassName="h-10 w-10 transition-colors group-hover:text-text-base"
                />
              </div>
              <h2 className="truncate text-[0.875rem] font-bold text-text-base">{playlist.name}</h2>
              <p className="mt-0.5 truncate text-[0.75rem] text-text-muted">
                {playlist.description ||
                  (playlist.source === "netease" ? "网易云歌单" : "本地歌单")}
              </p>
            </Link>
          </div>
        ))}
      </section>
    </TooltipProvider>
  );
}
