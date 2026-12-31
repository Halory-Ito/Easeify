import { usePageContentWidth } from "@/features/settings/hooks/use-page-width";
import { useShellPaddingSync } from "@/features/settings/hooks/use-shell-padding";
import { BackgroundShell } from "@/features/settings/components/BackgroundShell";
import { openRename } from "@/features/library/hooks/use-rename-item";
import { Link } from "@tanstack/react-router";
import {
  ChevronDown,
  ChevronRight,
  Disc3,
  FolderPlus,
  Heart,
  Home,
  Library,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
} from "lucide-react";
import { type MouseEvent, type ReactNode, useMemo, useState } from "react";
import { TitleBar } from "@/components/layout/TitleBar";
import { FullscreenPlayer } from "@/features/player/components/FullscreenPlayer";
import { useFullscreenControls } from "@/features/player/hooks/use-fullscreen-player";
import { usePlayerStore } from "@/features/player/stores/player-store";
import { PanelResizeHandle } from "./PanelResizeHandle";
import { usePanelWidths } from "./use-panel-widths";
import { useIdleControls } from "@/features/player/hooks/use-idle-controls";
import { cn } from "@/lib/utils";
import { ContextMenu, type ContextMenuItem } from "@/components/ui/ContextMenu";
import { PlaylistCover } from "@/features/library/components/PlaylistCover";
import { FolderCover } from "@/features/library/components/FolderCover";
import { useSidebarDrag } from "@/features/library/hooks/use-sidebar-drag";
import { compareSidebarOrder } from "@/features/library/utils/sidebar-order";

export interface SidebarPlaylistItem {
  sidebarOrder?: number;
  id: string;
  name: string;
  folderId?: string;
  hasCover?: boolean;
  coverUrl?: string;
}

export interface SidebarFolderItem {
  id: string;
  name: string;
  parentId?: string;
  hasCover?: boolean;
}

export interface AppShellProps {
  children: ReactNode;
  playerBar: ReactNode;
  rightPanel?: ReactNode;
  folders: SidebarFolderItem[];
  playlists: SidebarPlaylistItem[];
  onCreateFolder?: (parentId?: string) => void;
  onCreatePlaylist?: (folderId?: string) => void;
  onEditFolder?: (folderId: string) => void;
  onDeleteFolder?: (folderId: string) => void;
  onEditPlaylist?: (playlistId: string) => void;
  onDeletePlaylist?: (playlistId: string) => void;
}

const NAV_ITEMS = [
  { to: "/", label: "首页", icon: Home },
  { to: "/search", label: "搜索", icon: Search },
  { to: "/library", label: "音乐库", icon: Library },
  { to: "/liked", label: "我喜欢", icon: Heart },
  { to: "/settings", label: "设置", icon: Settings },
] as const;

type SidebarContextTarget =
  | { kind: "root" }
  | { kind: "folder"; folder: SidebarFolderItem }
  | { kind: "playlist"; playlist: SidebarPlaylistItem };

interface SidebarContextState {
  x: number;
  y: number;
  target: SidebarContextTarget;
}

interface SidebarTreeProps {
  drag: ReturnType<typeof useSidebarDrag>;
  parentId: string | undefined;
  depth: number;
  foldersByParent: Map<string | undefined, SidebarFolderItem[]>;
  playlistsByFolder: Map<string | undefined, SidebarPlaylistItem[]>;
  expandedIds: Set<string>;
  onToggleExpand: (folderId: string) => void;
  onFolderContextMenu: (event: MouseEvent, folder: SidebarFolderItem) => void;
  onPlaylistContextMenu: (event: MouseEvent, playlist: SidebarPlaylistItem) => void;
}

function SidebarTree({
  drag,
  parentId,
  depth,
  foldersByParent,
  playlistsByFolder,
  expandedIds,
  onToggleExpand,
  onFolderContextMenu,
  onPlaylistContextMenu,
}: SidebarTreeProps) {
  const childFolders = foldersByParent.get(parentId) ?? [];
  const childPlaylists = playlistsByFolder.get(parentId) ?? [];
  const indentPx = Math.min(depth, 5) * 12;

  return (
    <>
      {childFolders.map((folder) => {
        const isExpanded = expandedIds.has(folder.id);
        const hasChildren =
          (foldersByParent.get(folder.id)?.length ?? 0) > 0 ||
          (playlistsByFolder.get(folder.id)?.length ?? 0) > 0;

        return (
          <div key={folder.id} className="space-y-0.5">
            <div
              data-sidebar-folder={folder.id}
              onContextMenu={(event) => onFolderContextMenu(event, folder)}
              className={cn(
                "group flex items-center rounded-[var(--radius-control)] pr-2 transition-colors",
                drag.target?.folderId === folder.id && !drag.target.anchor
                  ? "bg-brand/20"
                  : "hover:bg-bg-interactive/60",
              )}
              style={{ paddingLeft: `${indentPx + 4}px` }}
            >
              <button
                type="button"
                aria-label={isExpanded ? `收起 ${folder.name}` : `展开 ${folder.name}`}
                onClick={() => onToggleExpand(folder.id)}
                className="flex h-7 w-6 shrink-0 cursor-pointer items-center justify-center text-text-muted hover:text-text-base"
              >
                {hasChildren ? (
                  isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )
                ) : (
                  <span className="h-3.5 w-3.5" />
                )}
              </button>
              <Link
                to="/folder/$id"
                params={{ id: folder.id }}
                activeProps={{
                  className: "text-text-base font-bold",
                }}
                inactiveProps={{
                  className: "text-text-muted hover:text-text-base",
                }}
                className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-1 text-[0.8125rem] transition-colors"
              >
                <FolderCover
                  folder={folder}
                  className="h-6 w-6 rounded-[var(--radius-media)] bg-bg-card-elevated"
                  iconClassName="h-3.5 w-3.5"
                />
                <span className="truncate">{folder.name}</span>
              </Link>
            </div>

            {isExpanded ? (
              <SidebarTree
                parentId={folder.id}
                drag={drag}
                depth={depth + 1}
                foldersByParent={foldersByParent}
                playlistsByFolder={playlistsByFolder}
                expandedIds={expandedIds}
                onToggleExpand={onToggleExpand}
                onFolderContextMenu={onFolderContextMenu}
                onPlaylistContextMenu={onPlaylistContextMenu}
              />
            ) : null}
          </div>
        );
      })}

      {childPlaylists.map((playlist) => (
        <Link
          key={playlist.id}
          draggable
          data-sidebar-playlist={playlist.id}
          data-sidebar-folder={parentId}
          to="/playlist/$id"
          params={{ id: playlist.id }}
          onContextMenu={(event) => onPlaylistContextMenu(event, playlist)}
          activeProps={{
            className: "bg-bg-selected text-text-base font-bold",
          }}
          inactiveProps={{
            className: "text-text-muted hover:bg-bg-interactive/60 hover:text-text-base",
          }}
          className={cn(
            "relative flex items-center gap-2 rounded-[var(--radius-control)] py-1.5 pr-3 text-[0.8125rem] transition-colors [&_img]:pointer-events-none",
            drag.source === playlist.id
              ? "opacity-50"
              : drag.target?.anchor === playlist.id &&
                  (drag.copying
                    ? "bg-brand/20 hover:bg-brand/20"
                    : [
                        "after:absolute after:inset-x-2 after:h-0.5 after:bg-brand",
                        drag.target.after ? "after:bottom-0" : "after:top-0",
                      ]),
          )}
          style={{ paddingLeft: `${indentPx + 28}px` }}
        >
          <PlaylistCover
            playlistId={playlist.id}
            hasCustomCover={playlist.hasCover}
            remoteCoverUrl={playlist.coverUrl}
            alt={playlist.name}
            className="h-6 w-6 rounded-[4px] bg-bg-card-elevated"
            iconClassName="h-3.5 w-3.5"
          />
          <span className="truncate">{playlist.name}</span>
        </Link>
      ))}
    </>
  );
}

export function AppShell({
  children,
  playerBar,
  rightPanel,
  folders,
  playlists,
  onCreateFolder,
  onCreatePlaylist,
  onEditFolder,
  onDeleteFolder,
  onEditPlaylist,
  onDeletePlaylist,
}: AppShellProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<SidebarContextState | null>(null);
  const pageWidth = usePageContentWidth();
  const removeShellPadding = useShellPaddingSync();
  const fullscreen = useFullscreenControls();
  const showRight = usePlayerStore((state) => state.panel !== null) && !!rightPanel;
  const panels = usePanelWidths(fullscreen, showRight, removeShellPadding);
  const controlsHidden = useIdleControls(fullscreen);

  const { foldersByParent, playlistsByFolder } = useMemo(() => {
    const fMap = new Map<string | undefined, SidebarFolderItem[]>();
    for (const folder of folders) {
      const key = folder.parentId || undefined;
      const list = fMap.get(key) ?? [];
      list.push(folder);
      fMap.set(key, list);
    }

    const pMap = new Map<string | undefined, SidebarPlaylistItem[]>();
    for (const playlist of playlists) {
      const key = playlist.folderId || undefined;
      const list = pMap.get(key) ?? [];
      list.push(playlist);
      pMap.set(key, list);
    }

    for (const list of pMap.values()) list.sort(compareSidebarOrder);
    return { foldersByParent: fMap, playlistsByFolder: pMap };
  }, [folders, playlists]);

  const handleToggleExpand = (folderId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const ensureExpanded = (folderId: string) => {
    setExpandedIds((prev) => {
      if (prev.has(folderId)) return prev;
      const next = new Set(prev);
      next.add(folderId);
      return next;
    });
  };

  const drag = useSidebarDrag(ensureExpanded);
  const handleRootContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY, target: { kind: "root" } });
  };

  const handleFolderContextMenu = (event: MouseEvent, folder: SidebarFolderItem) => {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({ x: event.clientX, y: event.clientY, target: { kind: "folder", folder } });
  };

  const handlePlaylistContextMenu = (event: MouseEvent, playlist: SidebarPlaylistItem) => {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      target: { kind: "playlist", playlist },
    });
  };

  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    if (!contextMenu) return [];
    const { target } = contextMenu;

    if (target.kind === "root") {
      const items: ContextMenuItem[] = [];
      if (onCreateFolder) {
        items.push({
          id: "create-folder",
          label: "新建文件夹",
          icon: <FolderPlus className="h-4 w-4" />,
          onSelect: () => onCreateFolder(undefined),
        });
      }
      if (onCreatePlaylist) {
        items.push({
          id: "create-playlist",
          label: "新建歌单",
          icon: <Plus className="h-4 w-4" />,
          onSelect: () => onCreatePlaylist(undefined),
        });
      }
      return items;
    }

    if (target.kind === "folder") {
      const items: ContextMenuItem[] = [];
      if (onCreateFolder) {
        items.push({
          id: "create-subfolder",
          label: "新建子文件夹",
          icon: <FolderPlus className="h-4 w-4" />,
          onSelect: () => {
            ensureExpanded(target.folder.id);
            onCreateFolder(target.folder.id);
          },
        });
      }
      if (onCreatePlaylist) {
        items.push({
          id: "create-playlist-in-folder",
          label: "在此新建歌单",
          icon: <Plus className="h-4 w-4" />,
          onSelect: () => {
            ensureExpanded(target.folder.id);
            onCreatePlaylist(target.folder.id);
          },
        });
      }
      items.push({
        id: "rename-folder",
        label: "重命名",
        icon: <Pencil className="h-4 w-4" />,
        onSelect: () => openRename("folder", target.folder),
      });
      if (onEditFolder) {
        items.push({
          id: "edit-folder",
          label: "编辑文件夹",
          icon: <Pencil className="h-4 w-4" />,
          dividerBefore: items.length > 0,
          onSelect: () => onEditFolder(target.folder.id),
        });
      }
      if (onDeleteFolder) {
        items.push({
          id: "delete-folder",
          label: "删除文件夹",
          icon: <Trash2 className="h-4 w-4" />,
          destructive: true,
          onSelect: () => onDeleteFolder(target.folder.id),
        });
      }
      return items;
    }

    const items: ContextMenuItem[] = [];
    items.push({
      id: "rename-playlist",
      label: "重命名",
      icon: <Pencil className="h-4 w-4" />,
      onSelect: () => openRename("playlist", target.playlist),
    });
    if (onEditPlaylist) {
      items.push({
        id: "edit-playlist",
        label: "编辑歌单",
        icon: <Pencil className="h-4 w-4" />,
        onSelect: () => onEditPlaylist(target.playlist.id),
      });
    }
    if (onDeletePlaylist) {
      items.push({
        id: "delete-playlist",
        label: "删除歌单",
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
        onSelect: () => onDeletePlaylist(target.playlist.id),
      });
    }
    return items;
  }, [
    contextMenu,
    onCreateFolder,
    onCreatePlaylist,
    onEditFolder,
    onDeleteFolder,
    onEditPlaylist,
    onDeletePlaylist,
  ]);

  return (
    <BackgroundShell>
      <TitleBar />
      <div
        className={cn(
          "flex min-h-0 flex-1",
          !removeShellPadding && "p-2 pb-0",
          panels.dragging && "select-none",
        )}
      >
        <div className={fullscreen ? "hidden" : "contents"}>
          {/* Left Navigation Sidebar */}
          <aside
            style={{ width: panels.left.width }}
            className={cn("hidden shrink-0 flex-col md:flex", !removeShellPadding && "gap-2")}
          >
            {/* Brand + Primary Nav */}
            <div
              className={cn(
                "flex flex-col gap-1 bg-bg-panel p-3",
                removeShellPadding ? "rounded-none" : "rounded-[var(--radius-surface)]",
              )}
            >
              <Link
                to="/"
                className="mb-2 flex items-center gap-2.5 px-2 py-1 text-[1.125rem] font-bold tracking-tight text-text-bright"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-on-brand">
                  <Disc3 className="h-5 w-5" />
                </span>
                <span className="font-[family-name:var(--font-title)]">Easeify</span>
              </Link>

              <nav aria-label="主导航" className="flex flex-col gap-0.5">
                {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    activeProps={{
                      className: "bg-bg-selected font-bold text-text-base",
                    }}
                    inactiveProps={{
                      className:
                        "font-normal text-text-muted hover:bg-bg-interactive/60 hover:text-text-base",
                    }}
                    className="flex items-center gap-3 rounded-[var(--radius-control)] px-3.5 py-2.5 text-[0.875rem] transition-colors"
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{label}</span>
                  </Link>
                ))}
              </nav>
            </div>

            {/* Local Folders & Playlists Tree (supports right-click context menu) */}
            <div
              onContextMenu={handleRootContextMenu}
              {...drag.events}
              className={cn(
                "flex min-h-0 flex-1 flex-col bg-bg-panel p-3",
                removeShellPadding ? "rounded-none" : "rounded-[var(--radius-surface)]",
              )}
            >
              <div className="flex-1 space-y-0.5 overflow-y-auto pr-1">
                {folders.length === 0 && playlists.length === 0 ? (
                  <div className="flex h-full items-center justify-center">
                    <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-text-muted select-none">
                      <Plus className="h-4 w-4" />
                      <span>右键新建</span>
                    </span>
                  </div>
                ) : (
                  <SidebarTree
                    drag={drag}
                    parentId={undefined}
                    depth={0}
                    foldersByParent={foldersByParent}
                    playlistsByFolder={playlistsByFolder}
                    expandedIds={expandedIds}
                    onToggleExpand={handleToggleExpand}
                    onFolderContextMenu={handleFolderContextMenu}
                    onPlaylistContextMenu={handlePlaylistContextMenu}
                  />
                )}
              </div>
              {(drag.source || drag.album) && (
                <div
                  className={cn(
                    "rounded-[var(--radius-control)] py-2 text-center text-sm",
                    drag.target && !drag.target.folderId && !drag.target.anchor
                      ? "bg-brand/20 text-brand"
                      : "bg-bg-interactive text-text-secondary",
                  )}
                >
                  {drag.album ? "在根目录创建专辑歌单" : "移至根目录"}
                </div>
              )}
            </div>
          </aside>
          <PanelResizeHandle {...panels.left} flush={removeShellPadding} />

          {/* Main Scrollable Surface */}
          <main
            className={cn(
              "relative isolate flex min-w-0 flex-1 flex-col overflow-hidden bg-bg-panel",
              removeShellPadding ? "rounded-none" : "rounded-[var(--radius-surface)]",
            )}
          >
            <div
              style={{ width: pageWidth }}
              className="mx-auto min-h-0 flex-1 overflow-y-auto px-6 py-5 motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]"
            >
              {children}
            </div>
          </main>
        </div>
        {fullscreen && <FullscreenPlayer controlsHidden={controlsHidden} />}

        {/* Optional Right Panel (Lyrics & Track Details) */}
        <div className={showRight ? "contents" : "hidden"}>
          <PanelResizeHandle {...panels.right} flush={removeShellPadding} />
        </div>
        <div
          className={showRight ? "flex shrink-0" : "hidden"}
          style={{ width: panels.right.width }}
        >
          {rightPanel}
        </div>
      </div>

      {/* Persistent Bottom Now-Playing Bar */}
      <div
        inert={controlsHidden}
        className={cn(
          "shrink-0 transition-[margin,opacity] duration-200 motion-reduce:transition-none",
          controlsHidden && "-mb-[84px] opacity-0",
        )}
      >
        {playerBar}
      </div>

      <ContextMenu
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : null}
        items={contextMenuItems}
        onClose={() => setContextMenu(null)}
      />
    </BackgroundShell>
  );
}
