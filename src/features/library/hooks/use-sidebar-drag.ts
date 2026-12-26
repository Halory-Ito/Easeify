import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { getEaseifyDb } from "@/lib/db/db";
import { moveInSidebar } from "../utils/sidebar-order";
import { isTrackDrag, takeDraggedTrack } from "../utils/track-drag";
import { useLibraryActions } from "./use-local-library";
import { albumDragType } from "../utils/album-drop";
import { importOnlineAlbum } from "./import-online-album";

interface Destination {
  folderId?: string;
  anchor?: string;
  after?: boolean;
}

function destination(event: DragEvent): Destination {
  const row = (event.target as Element).closest<HTMLElement>(
    "[data-sidebar-playlist],[data-sidebar-folder]",
  );
  if (!row) return {};
  const anchor = row.dataset.sidebarPlaylist;
  const rect = row.getBoundingClientRect();
  return {
    folderId: row.dataset.sidebarFolder,
    anchor,
    after: !!anchor && event.clientY > rect.top + rect.height / 2,
  };
}

async function move(id: string, target: Destination) {
  const db = getEaseifyDb();
  if (!db) throw new Error();
  await db.transaction("rw", [db.playlists, db.playlistFolders], async () => {
    if (target.folderId && !(await db.playlistFolders.get(target.folderId))) throw new Error();
    const items = await db.playlists.orderBy("updatedAt").reverse().toArray();
    const changes = moveInSidebar(items, id, target.folderId, target.anchor, target.after);
    await Promise.all(changes.map(({ id, ...fields }) => db.playlists.update(id, fields)));
  });
}

export function useSidebarDrag(expand: (id: string) => void) {
  const client = useQueryClient();
  const { addTrackToPlaylist } = useLibraryActions();
  const [source, setSource] = useState<string>();
  const [target, setTarget] = useState<Destination>();
  const [album, setAlbum] = useState(false);
  function reset() {
    setAlbum(false);
    setSource(undefined);
    setTarget(undefined);
  }
  useEffect(() => {
    // A cancelled drag ends at the originating row, outside the sidebar.
    window.addEventListener("dragend", reset);
    return () => window.removeEventListener("dragend", reset);
  }, []);
  return {
    album,
    copying: !source,
    source,
    target,
    events: {
      onDragStart(event: DragEvent) {
        const id = (event.target as Element).closest<HTMLElement>("[data-sidebar-playlist]")
          ?.dataset.sidebarPlaylist;
        if (!id) return;
        event.dataTransfer.clearData();
        event.dataTransfer.setData("application/x-easeify-playlist", id);
        event.dataTransfer.effectAllowed = "move";
        setSource(id);
      },
      onDragOver(event: DragEvent) {
        if (isTrackDrag(event.dataTransfer)) {
          event.preventDefault();
          const next = destination(event);
          event.dataTransfer.dropEffect = next.anchor ? "copy" : "none";
          if (target?.anchor !== next.anchor) setTarget(next.anchor ? next : undefined);
          return;
        }
        const isAlbum = event.dataTransfer.types.includes(albumDragType);
        if (!source && !isAlbum) return;
        setAlbum(isAlbum);
        event.preventDefault();
        const next = destination(event);
        event.dataTransfer.dropEffect = isAlbum ? "copy" : next.anchor === source ? "none" : "move";
        if (
          !target ||
          target.anchor !== next.anchor ||
          target.folderId !== next.folderId ||
          target.after !== next.after
        )
          setTarget(next);
      },
      onDragLeave(event: DragEvent) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setTarget(undefined);
          setAlbum(false);
        }
      },
      onDragEnd: reset,
      onDrop(event: DragEvent) {
        if (isTrackDrag(event.dataTransfer)) {
          event.preventDefault();
          const { anchor } = destination(event);
          const track = takeDraggedTrack(event.dataTransfer);
          reset();
          if (!anchor || !track) return;
          void addTrackToPlaylist(anchor, track)
            .then((added) => {
              if (added) toast.success(`已将「${track.title}」添加到歌单`);
              else toast.info("歌单中已有这首歌曲");
            })
            .catch(() => toast.error("添加歌曲失败，请重试"));
          return;
        }
        if (event.dataTransfer.types.includes(albumDragType)) {
          event.preventDefault();
          const next = destination(event);
          const albumId = event.dataTransfer.getData(albumDragType);
          reset();
          toast.promise(importOnlineAlbum(client, albumId, next.anchor, next.folderId), {
            loading: "正在添加专辑…",
            success(message) {
              if (next.folderId) expand(next.folderId);
              return message;
            },
            error: "无法添加专辑，请检查专辑曲目和目标位置后重试",
          });
          return;
        }
        if (!source) return;
        event.preventDefault();
        const next = destination(event);
        reset();
        if (next.anchor === source) return;
        void move(source, next)
          .then(() => {
            if (next.folderId) expand(next.folderId);
          })
          .catch(() => toast.error("歌单移动失败，请重试"));
      },
    },
  };
}
