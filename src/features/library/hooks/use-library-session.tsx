import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useCatalogOverview } from "@/features/catalog/hooks/use-catalog";
import { useAutoScanLocalFolders } from "@/features/local-music/hooks/use-local-music";
import { getEaseifyDb, type Playlist, type PlaylistFolder } from "@/lib/db/db";
import { isTauriRuntime } from "@/lib/tauri";

interface SidebarData {
  folders: PlaylistFolder[];
  playlists: Playlist[];
  isLibraryLoading: boolean;
}

function useSessionData() {
  const [enabled, enableCatalog] = useState(false);
  const catalog = useCatalogOverview(enabled);
  const scan = useAutoScanLocalFolders();
  const localFolders = useLiveQuery(
    async () => getEaseifyDb()?.localFolders.toArray() ?? [],
    [],
    [],
  );
  const hasAutoScanFolders = localFolders.some(
    (folder) => folder.dirHandle || (folder.dirPath && isTauriRuntime()),
  );
  const pendingPermissionFolders = scan.pendingPermissionFolders.filter((pending) =>
    localFolders.some((folder) => folder.id === pending.id),
  );
  return {
    ...catalog,
    ...scan,
    localFolders,
    hasAutoScanFolders,
    pendingPermissionFolders,
    enableCatalog,
  };
}

const Session = createContext<(SidebarData & ReturnType<typeof useSessionData>) | null>(null);

export function LibrarySession({ children, ...sidebar }: SidebarData & { children: ReactNode }) {
  const data = useSessionData();
  return <Session.Provider value={{ ...sidebar, ...data }}>{children}</Session.Provider>;
}

export function useLibrarySession() {
  const session = useContext(Session);
  if (!session) throw new Error("Missing LibrarySession");
  const { enableCatalog } = session;
  useEffect(() => {
    enableCatalog(true);
  }, [enableCatalog]);
  return session;
}
