import { RenameItemDialog } from "@/features/library/components/RenameItemDialog";
import { DownloadTrackDialog } from "@/features/netease/components/DownloadTrackDialog";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Toaster } from "@/components/ui/sonner";
import {
  type EditorInitialValues,
  type EditorSubmitPayload,
  FolderPlaylistEditorModal,
} from "@/features/library/components/FolderPlaylistEditorModal";
import { useDailyPlaylistAutoSync } from "@/features/library/hooks/use-daily-playlist-sync";
import {
  useLibraryActions,
  useLocalPlaylists,
  usePlaylistFolders,
} from "@/features/library/hooks/use-local-library";
import { LibrarySession } from "@/features/library/hooks/use-library-session";
import { LyricPanel } from "@/features/player/components/LyricPanel";
import { QueuePanel } from "@/features/player/components/QueuePanel";
import { PlayerBar } from "@/features/player/components/PlayerBar";
import { useDesktopLyricsHostSync } from "@/features/player/hooks/use-desktop-lyrics";
import { SplashScreenOverlay } from "@/features/settings/components/SplashScreenOverlay";
import { useAccentColorSync } from "@/features/settings/hooks/use-accent-color";
import { useFontSync } from "@/features/settings/hooks/use-font";
import { useFontSizeSync } from "@/features/settings/hooks/use-font-size";
import { useLanguageSync } from "@/features/settings/hooks/use-language";
import { useRadiusSync } from "@/features/settings/hooks/use-radius";
import { useThemeSync } from "@/features/settings/hooks/use-theme";
import { useTitleBarSync } from "@/features/settings/hooks/use-titlebar";
import { SPLASH_BOOT_SCRIPT } from "@/features/settings/utils/splash-screen";
import type { Playlist, PlaylistFolder } from "@/lib/db/db";
import type { RouterContext } from "@/router";
import appCss from "@/styles/app.css?url";

interface SidebarEditorState {
  kind: "folder" | "playlist";
  mode: "edit";
  initialValues: EditorInitialValues;
}

type SidebarDeleteTarget =
  | { kind: "folder"; item: PlaylistFolder }
  | { kind: "playlist"; item: Playlist }
  | null;

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Easeify — Local-First Music Player" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  component: RootComponent,
});

function DesktopLyricsHostBridge() {
  useDesktopLyricsHostSync();
  return null;
}

function RootComponent() {
  const isDesktopLyricsRoute = useRouterState({
    select: (state) => state.location.pathname === "/desktop-lyrics",
  });
  useThemeSync();
  useAccentColorSync();
  useRadiusSync();
  useLanguageSync();
  useFontSync();
  useFontSizeSync();

  if (isDesktopLyricsRoute) {
    return (
      <RootDocument transparent>
        <Outlet />
      </RootDocument>
    );
  }

  return <MainWindowRoot />;
}

function MainWindowRoot() {
  useTitleBarSync();
  const { queryClient } = Route.useRouteContext();
  const { folders, isLoading: foldersLoading } = usePlaylistFolders();
  const { playlists, isLoading: playlistsLoading } = useLocalPlaylists();
  useDailyPlaylistAutoSync(queryClient, playlists);
  const {
    createFolder,
    updateFolder,
    deleteFolder,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
  } = useLibraryActions();

  const [editor, setEditor] = useState<SidebarEditorState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SidebarDeleteTarget>(null);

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
    <RootDocument>
      <QueryClientProvider client={queryClient}>
        <AppShell
          folders={folders}
          playlists={playlists}
          playerBar={<PlayerBar />}
          rightPanel={
            <>
              <LyricPanel />
              <QueuePanel />
            </>
          }
          onCreateFolder={(parentId) => void createFolder({ name: "", parentId })}
          onCreatePlaylist={(folderId) => void createPlaylist({ name: "", folderId })}
          onEditFolder={(folderId) => {
            const folder = folders.find((item) => item.id === folderId);
            if (!folder) return;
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
            });
          }}
          onDeleteFolder={(folderId) => {
            const folder = folders.find((item) => item.id === folderId);
            if (folder) setDeleteTarget({ kind: "folder", item: folder });
          }}
          onEditPlaylist={(playlistId) => {
            const playlist = playlists.find((item) => item.id === playlistId);
            if (!playlist) return;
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
            });
          }}
          onDeletePlaylist={(playlistId) => {
            const playlist = playlists.find((item) => item.id === playlistId);
            if (playlist) setDeleteTarget({ kind: "playlist", item: playlist });
          }}
        >
          <LibrarySession
            folders={folders}
            playlists={playlists}
            isLibraryLoading={foldersLoading || playlistsLoading}
          >
            <Outlet />
          </LibrarySession>
        </AppShell>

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

        <RenameItemDialog />
        <DownloadTrackDialog />
        <DesktopLyricsHostBridge />
        <SplashScreenOverlay />
        <Toaster />
      </QueryClientProvider>
    </RootDocument>
  );
}

function RootDocument({
  children,
  transparent = false,
}: Readonly<{ children: ReactNode; transparent?: boolean }>) {
  return (
    <html
      lang="zh-CN"
      data-theme="dark"
      data-transparent={transparent ? "true" : undefined}
      className="dark"
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: SPLASH_BOOT_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
